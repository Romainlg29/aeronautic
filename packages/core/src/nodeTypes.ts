import type { Node } from "three/webgpu";

/** A TSL node that gives a number. */
export type FloatNode = Node<"float">;

/** A TSL node that gives two numbers. */
export type Vector2Node = Node<"vec2">;

/** A TSL node that gives three numbers, a position, a direction or a colour. */
export type Vector3Node = Node<"vec3">;

/** A TSL node that gives four numbers. */
export type Vector4Node = Node<"vec4">;

/** A TSL node that gives true or false. */
export type BooleanNode = Node<"bool">;
