// What the game gets when it imports "three": all of the real three.js, except
// that the renderer is shared between versions (stage.js) and that everything
// you could point at remembers which line of the game made it.
import * as T from "three-real";
import { Renderer, note } from "./stage.js";
export * from "three-real";
export { Renderer as WebGLRenderer };
export class Mesh extends T.Mesh { constructor(...a) { super(...a); note(this); } }
export class InstancedMesh extends T.InstancedMesh { constructor(...a) { super(...a); note(this); } }
export class SkinnedMesh extends T.SkinnedMesh { constructor(...a) { super(...a); note(this); } }
export class Group extends T.Group { constructor(...a) { super(...a); note(this); } }
export class Points extends T.Points { constructor(...a) { super(...a); note(this); } }
export class Sprite extends T.Sprite { constructor(...a) { super(...a); note(this); } }
