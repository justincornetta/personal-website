// The running order.
import { card, s1, s2 } from "./scenes1.js";
import { s3, s4, s5 } from "./scenes2.js";
import { s6, s7, s8, s9 } from "./scenes3.js";
import { s10a, s10b, s11 } from "./scenes4.js";
import { s12 } from "./scenes5.js";
import { s13 } from "./scenes6.js";
import { bow } from "./scenes7.js";
s10b.cast = ["cornbot", "cop"]; s11.cast = ["cornbot", "cop", "decoy"]; card.cast = s12.cast = s10a.cast = ["cornbot"]; s1.cast = s6.cast = s7.cast = s8.cast = s9.cast = ["justin", "cornbot"]; s2.cast = ["justin", "cornbot", "mom", "jacqueline"]; s3.cast = s4.cast = ["ashley", "vito", "commander"]; s5.cast = [...s3.cast, "violinist"];
export const FILM = [card, s1, s2, s3, s4, s5, s6, s7, s8, s9, s10a, s10b, s11, s12, s13, bow];
s13.cast = ["justin", "ashley", "vito", "mom-lo", "jacqueline-lo", "dad-lo", "danielle-lo", "justin2-lo", "amanda-lo", "ryan-lo", "everly-lo", "commander", "cornbot", "violinist"];
bow.cast = ["cop-lo", "decoy", "violinist", "amanda-lo", "ryan-lo", "everly-lo", "danielle-lo", "justin2-lo", "mom-lo", "dad-lo", "jacqueline-lo", "commander-lo", "ashley-lo", "vito-lo", "justin-lo", "cornbot"];
