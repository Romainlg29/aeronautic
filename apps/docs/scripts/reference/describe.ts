import {
  type ClassDeclaration,
  type Declaration,
  type Expression,
  getCombinedModifierFlags,
  isClassDeclaration,
  isIntersectionTypeNode,
  isObjectLiteralExpression,
  isParameterDeclaration,
  isPropertyDeclaration,
  isPropertySignatureDeclaration,
  isTypeAliasDeclaration,
  isTypeLiteralNode,
  isVariableDeclaration,
  type Node,
  type TypeNode,
  type VariableDeclaration,
} from "typescript/ast";
import {
  type Checker,
  type JSDocTagInfo,
  ModifierFlags,
  type Signature,
  SignatureKind,
  type Symbol as DeclaredSymbol,
  SymbolFlags,
  TypeFormatFlags,
} from "typescript/sync";
import { REPOSITORY } from "./entry-points.ts";

const SOURCE_URL = "https://github.com/Romainlg29/aeronautic/blob/main/";
const TYPE_FORMAT =
  TypeFormatFlags.NoTruncation |
  TypeFormatFlags.UseAliasDefinedOutsideCurrentScope |
  TypeFormatFlags.WriteArrowStyleSignature;

export type Kind =
  | "Component"
  | "Hook"
  | "Class"
  | "Function"
  | "Constant"
  | "Type";

/** A field of a type or a member of a class, a row of its table. */
export type Field = { name: string; type: string; description: string };

/** One export, as the reference lists it. */
export type Entry = {
  name: string;
  kind: Kind;
  signature: string;
  fields: Field[];
  description: string;
  parameters: Field[];
  returns: string;
  examples: string[];
  sourceLink: string;
};

/** What reads the declarations: one program over every package. */
export type Reader = { checker: Checker };

const tagText = (tag: JSDocTagInfo) => (tag.text ?? "").trim();

/** Where a symbol is first declared: the compiler sends it when asked. */
const declarationOf = (symbol: DeclaredSymbol) =>
  symbol.declarations[0]?.resolve();

const descriptionOf = ({ checker }: Reader, symbol: DeclaredSymbol) =>
  symbol.getDocumentationComment(checker).trim();

const typeText = ({ checker }: Reader, symbol: DeclaredSymbol, at: Node) =>
  checker.typeToString(
    checker.getTypeOfSymbolAtLocation(symbol, at),
    at,
    TYPE_FORMAT,
  );

/** The type as it is written, or as it is inferred where it is not. */
const declaredType = (reader: Reader, symbol: DeclaredSymbol, at: Node) => {
  const declaration = symbol.valueDeclaration?.resolve();
  const written =
    declaration &&
    (isPropertySignatureDeclaration(declaration) ||
      isPropertyDeclaration(declaration) ||
      isParameterDeclaration(declaration))
      ? declaration.type?.getText()
      : undefined;

  return written ?? typeText(reader, symbol, at);
};

const isOptional = (symbol: DeclaredSymbol) =>
  (symbol.flags & SymbolFlags.Optional) !== 0;

const toField = (reader: Reader, symbol: DeclaredSymbol, at: Node): Field => ({
  name: `${symbol.name}${isOptional(symbol) ? "?" : ""}`,
  type: declaredType(reader, symbol, at),
  description: descriptionOf(reader, symbol),
});

/** Whether a member is for an app: not protected, nor marked internal. */
const isPublic = ({ checker }: Reader, symbol: DeclaredSymbol) => {
  const declaration = declarationOf(symbol);
  const hidden = ModifierFlags.Private | ModifierFlags.Protected;

  return (
    declaration !== undefined &&
    (getCombinedModifierFlags(declaration) & hidden) === 0 &&
    !symbol.name.startsWith("_") &&
    !symbol.getJsDocTags(checker).some(({ name }) => name === "internal")
  );
};

/** The fields a type states itself, without what it takes from others. */
const ownFields = (reader: Reader, node: TypeNode): Field[] => {
  if (isIntersectionTypeNode(node)) {
    return node.types.flatMap((type) => ownFields(reader, type));
  }

  if (!isTypeLiteralNode(node)) return [];

  return reader.checker
    .getTypeAtLocation(node)
    .getProperties()
    .map((symbol) => toField(reader, symbol, node));
};

const parametersText = (reader: Reader, signature: Signature, at: Node) =>
  signature
    .getParameters()
    .map((parameter) => {
      const { name, type } = toField(reader, parameter, at);
      const declaration = parameter.valueDeclaration?.resolve();
      const isGiven =
        declaration !== undefined &&
        isParameterDeclaration(declaration) &&
        declaration.initializer !== undefined;

      // A destructured parameter has no name of its own
      return `${name.replace(/^__\d+$/, "options")}${isGiven ? "?" : ""}: ${type}`;
    })
    .join(", ");

const callText = (reader: Reader, signature: Signature, at: Node) => {
  const generics = signature
    .getTypeParameters()
    .map((parameter) => {
      const symbol = parameter.getSymbol();

      return symbol && declarationOf(symbol)?.getText();
    })
    .join(", ");
  const returned = reader.checker.typeToString(
    signature.getReturnType(),
    at,
    TYPE_FORMAT,
  );

  return `${generics === "" ? "" : `<${generics}>`}(${parametersText(reader, signature, at)}): ${returned}`;
};

type Described = Pick<Entry, "kind" | "signature" | "fields">;

const describeClass = (
  reader: Reader,
  symbol: DeclaredSymbol,
  declaration: ClassDeclaration,
): Described => {
  const { checker } = reader;
  const constructed = checker
    .getSignaturesOfType(
      checker.getTypeOfSymbolAtLocation(symbol, declaration),
      SignatureKind.Construct,
    )
    .map(
      (signature) =>
        `new ${symbol.name}(${parametersText(reader, signature, declaration)})`,
    );

  return {
    kind: "Class",
    signature: constructed.join("\n"),
    fields: [...symbol.getMembers().values()]
      .filter(
        (member) => /^[a-z]/i.test(member.name) && isPublic(reader, member),
      )
      .map((member) => toField(reader, member, declaration)),
  };
};

/** Defaults and tables read best as they are written. */
const isWrittenOut = (name: string, node: Expression | undefined) =>
  node !== undefined &&
  (name.startsWith("default") || isObjectLiteralExpression(node));

const kindOfFunction = (name: string, isReact: boolean): Kind => {
  if (/^use[A-Z]/.test(name)) return "Hook";

  return isReact && /^[A-Z]/.test(name) ? "Component" : "Function";
};

const describeValue = (
  reader: Reader,
  symbol: DeclaredSymbol,
  declaration: VariableDeclaration,
): Described => {
  const { name } = symbol;
  const isReact = declaration.getSourceFile().fileName.includes("/react/");
  const calls = reader.checker.getSignaturesOfType(
    reader.checker.getTypeOfSymbolAtLocation(symbol, declaration),
    SignatureKind.Call,
  );
  const kind = calls.length > 0 ? kindOfFunction(name, isReact) : "Constant";

  if (isWrittenOut(name, declaration.initializer)) {
    return { kind, signature: `const ${declaration.getText()}`, fields: [] };
  }

  if (kind === "Component" && declaration.type) {
    const signature = `const ${name}: ${declaration.type.getText()}`;

    return { kind, signature, fields: [] };
  }

  const signature =
    calls.length > 0
      ? calls
          .map((call) => `${name}${callText(reader, call, declaration)}`)
          .join("\n")
      : `const ${name}: ${typeText(reader, symbol, declaration)}`;

  return { kind, signature, fields: [] };
};

const describeDeclaration = (
  reader: Reader,
  symbol: DeclaredSymbol,
  declaration: Declaration,
): Described | undefined => {
  if (isClassDeclaration(declaration)) {
    return describeClass(reader, symbol, declaration);
  }

  if (isVariableDeclaration(declaration)) {
    return describeValue(reader, symbol, declaration);
  }

  if (!isTypeAliasDeclaration(declaration)) return undefined;

  const fields = ownFields(reader, declaration.type);
  const signature = declaration.getText().replace(/^export /, "");

  // A table says it with its comments; what it is built on stays in words
  return {
    kind: "Type",
    signature: fields.length > 0 ? "" : signature,
    fields,
  };
};

const linkTo = (declaration: Declaration) => {
  const file = declaration.getSourceFile();
  const { line } = file.getLineAndCharacterOfPosition(declaration.getStart());

  return `${SOURCE_URL}${file.fileName.slice(REPOSITORY.length)}#L${line + 1}`;
};

/** Reads one export of an entry point, or nothing for what is not ours. */
export const describeExport = (
  reader: Reader,
  exported: DeclaredSymbol,
): Entry | undefined => {
  const { checker } = reader;
  const isAlias = (exported.flags & SymbolFlags.Alias) !== 0;
  const symbol = isAlias ? checker.getAliasedSymbol(exported) : exported;
  const declaration = declarationOf(symbol);

  if (!declaration || declaration.getSourceFile().isDeclarationFile) {
    return undefined;
  }

  const tags = symbol.getJsDocTags(checker);

  // Shared between our own packages, and free to change
  if (tags.some(({ name }) => name === "internal")) {
    return undefined;
  }

  const described = describeDeclaration(reader, symbol, declaration);

  if (!described) return undefined;

  const parameters = tags
    .filter(({ name }) => name === "param")
    .map((tag) => {
      const [, name = "", description = ""] =
        tagText(tag).match(/^(\S+)\s*([\s\S]*)$/) ?? [];

      return { name, type: "", description };
    });

  return {
    ...described,
    name: exported.name,
    description: descriptionOf(reader, symbol),
    parameters,
    returns: tags
      .filter(({ name }) => name === "returns")
      .map((tag) => tagText(tag))
      .join(" "),
    examples: tags
      .filter(({ name }) => name === "example")
      .map((tag) => tagText(tag)),
    sourceLink: linkTo(declaration),
  };
};
