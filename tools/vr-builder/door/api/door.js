import { Sandbox } from "@vercel/sandbox";
import { makeDoor } from "../door.mjs";

const door = makeDoor({
  find: () => Sandbox.get({ name: process.env.SANDBOX }),
  secret: process.env.DOOR_SECRET, signIn: process.env.SIGN_IN, home: `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`,
});
export { door as OPTIONS, door as POST };
