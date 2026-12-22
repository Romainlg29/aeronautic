import { defineRule } from "./define.js";

const mathTypes = new Set([
  "Vector2",
  "Vector3",
  "Vector4",
  "Matrix3",
  "Matrix4",
  "Quaternion",
  "Euler",
  "Color",
  "Box2",
  "Box3",
  "Sphere",
  "Ray",
  "Plane",
  "Line3",
  "Triangle",
]);
const arrayMethods = new Set([
  "map",
  "filter",
  "reduce",
  "reduceRight",
  "forEach",
  "flatMap",
  "push",
  "bind",
]);
const staticCalls = new Map([
  ["Array", new Set(["from"])],
  ["Object", new Set(["keys", "entries", "values", "fromEntries"])],
  ["JSON", new Set(["stringify"])],
]);
const taskFile = /(?:Tasks?|Worker|\.worker)\.[cm]?[jt]sx?$/;
const hotTag = /^\*[\s\S]*@hot\b/;
const frameHooks = new Set(["useFrame", "onBeforeRender", "onAfterRender"]);

const calleeName = (callee) =>
  callee.type === "Identifier"
    ? callee.name
    : callee.type === "MemberExpression" && !callee.computed
      ? callee.property.name
      : undefined;

const keyName = (node) =>
  node.key?.type === "Identifier" && !node.computed ? node.key.name : undefined;

/** Whether a string literal is one side of a `+`, which allocates a new string every frame. */
const concatenates = (node) =>
  node.operator === "+" &&
  [node.left, node.right].some(
    (side) =>
      (side.type === "Literal" && typeof side.value === "string") ||
      side.type === "TemplateLiteral",
  );

/** Whether the right side of a `+=` is a string: a string literal, a template literal or a concatenation (`+=` of numbers is not).
 * A `+=` with a call, member or identifier on the right is not checked: there is no type information to tell a string from a number. */
const stringOperand = (node) =>
  (node.type === "Literal" && typeof node.value === "string") ||
  node.type === "TemplateLiteral" ||
  (node.type === "BinaryExpression" && concatenates(node));

// `/** @hot */` sits above the statement, member or export that holds the function
const taggedHot = (node, sourceCode, hotComments) => {
  for (let current = node; current; current = current.parent) {
    const text = sourceCode.text;

    if (
      hotComments.some(
        (comment) =>
          comment.range[1] <= current.range[0] &&
          text.slice(comment.range[1], current.range[0]).trim() === "",
      )
    ) {
      return true;
    }

    if (
      !/^(?:VariableDeclarator|VariableDeclaration|ExportNamedDeclaration|MethodDefinition|PropertyDefinition|Property)$/.test(
        current.parent?.type ?? "",
      )
    ) {
      return false;
    }
  }

  return false;
};

const isFrameCallback = (node) => {
  const { parent } = node;

  if (parent.type === "CallExpression") {
    return (
      parent.arguments[0] === node &&
      frameHooks.has(calleeName(parent.callee) ?? "")
    );
  }

  if (parent.type === "AssignmentExpression") {
    return (
      parent.right === node && frameHooks.has(calleeName(parent.left) ?? "")
    );
  }

  return (
    /^(?:Property|MethodDefinition|PropertyDefinition)$/.test(parent.type) &&
    parent.value === node &&
    frameHooks.has(keyName(parent) ?? "")
  );
};

/** Keeps count of the hot functions the walk is inside. */
const trackHotFunctions = (sourceCode, path, report) => {
  const hotComments = sourceCode
    .getAllComments()
    .filter(
      (comment) => comment.type === "Block" && hotTag.test(comment.value),
    );
  const wholeFileHot = taskFile.test(path);
  const hotFunctions = new WeakSet();
  let hotDepth = 0;

  return {
    isHot: () => hotDepth > 0,
    enter: (node) => {
      if (hotDepth > 0) {
        report(
          node,
          "A closure",
          "hoist it to module level, or pass the state in as an argument",
        );
      }

      if (
        wholeFileHot ||
        isFrameCallback(node) ||
        taggedHot(node, sourceCode, hotComments)
      ) {
        hotFunctions.add(node);
        hotDepth += 1;
      }
    },
    exit: (node) => {
      if (hotFunctions.has(node)) hotDepth -= 1;
    },
  };
};

/** The node types that allocate wherever they stand, what to call them, and what to write instead. */
const allocatingNodes = [
  [
    "ObjectExpression",
    "An object literal",
    "write into a preallocated object or a typed array",
  ],
  [
    "ArrayExpression",
    "An array literal",
    "write into a preallocated typed array",
  ],
  ["SpreadElement", "Spread", "loop over the items with an index"],
  ["RestElement", "Rest", "take the values as separate parameters"],
  ["ArrayPattern", "Array destructuring", "read the items by index"],
  [
    "TemplateLiteral",
    "A template string",
    "build the string outside the per-frame path",
  ],
];

const checkCall = (node, report) => {
  const { callee } = node;

  if (callee.type !== "MemberExpression" || callee.computed) return;

  const name = callee.property.name;
  const owner =
    callee.object.type === "Identifier" ? callee.object.name : undefined;

  if (owner === "Math" && name === "hypot") {
    report(
      node,
      "Math.hypot",
      "take the square root of the sum of squares, ten times faster too",
    );
  } else if (owner !== undefined && staticCalls.get(owner)?.has(name)) {
    report(
      node,
      `${owner}.${name}`,
      "loop with an index over typed arrays or a Map",
    );
  } else if (
    arrayMethods.has(name) &&
    !(owner !== undefined && staticCalls.has(owner))
  ) {
    report(
      node,
      `.${name}()`,
      "use an indexed loop over a typed array sized up front",
    );
  }
};

const checkNew = (node, report) => {
  const name = calleeName(node.callee);

  if (name !== undefined && mathTypes.has(name)) {
    report(node, `new ${name}`, "use a module-level scratch object");
  }
};

const checkStrings = (node, report) => {
  const fix = "build the string outside the per-frame path";

  if (node.type === "BinaryExpression" && concatenates(node)) {
    report(node, "String concatenation", fix);
  }

  if (
    node.type === "AssignmentExpression" &&
    node.operator === "+=" &&
    stringOperand(node.right)
  ) {
    report(node, "String building with +=", fix);
  }
};

export const noAllocationInHotCode = defineRule(
  "no-allocation-in-hot-code",
  "Hot code (`@hot`, `useFrame`, `onBeforeRender`, worker tasks) allocates nothing per call.",
  (context, path) => {
    const report = (node, what, fix) =>
      context.report({
        node,
        message: `${what} in hot code allocates on every call: ${fix}.`,
      });
    const functions = trackHotFunctions(context.sourceCode, path, report);

    const inHot = (check) => (node) => {
      if (functions.isHot()) check(node, report);
    };

    return {
      ArrowFunctionExpression: functions.enter,
      "ArrowFunctionExpression:exit": functions.exit,
      FunctionExpression: functions.enter,
      "FunctionExpression:exit": functions.exit,
      FunctionDeclaration: functions.enter,
      "FunctionDeclaration:exit": functions.exit,
      ...Object.fromEntries(
        allocatingNodes.map(([type, what, fix]) => [
          type,
          inHot((node) => report(node, what, fix)),
        ]),
      ),
      AssignmentExpression: inHot(checkStrings),
      BinaryExpression: inHot(checkStrings),
      NewExpression: inHot(checkNew),
      CallExpression: inHot(checkCall),
    };
  },
);
