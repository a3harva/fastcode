#!/bin/sh
# Builds the TypeScript/JavaScript fixture for tslsp.mjs at $1: a small project with cross-file
# imports, a React-free .tsx file, a JavaScript module checked through JSDoc, deliberate type
# errors, and a fake installed package under node_modules (with its own .d.ts) so go to
# definition into a library can be checked without a network install.
set -eu
dir="$1"
rm -rf "$dir"; mkdir -p "$dir/src" "$dir/node_modules/tinyfmt"; cd "$dir"
git init -q -b main; git config user.email t@t; git config user.name t
cat > tsconfig.json <<'JSON'
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "strict": true,
    "jsx": "preserve",
    "allowJs": true,
    "checkJs": true,
    "noEmit": true,
    "skipLibCheck": true
  },
  "include": ["src"]
}
JSON
cat > package.json <<'JSON'
{ "name": "tsfix", "private": true, "type": "module", "dependencies": { "tinyfmt": "1.0.0" } }
JSON
cat > node_modules/tinyfmt/package.json <<'JSON'
{ "name": "tinyfmt", "version": "1.0.0", "type": "module", "main": "index.js", "types": "index.d.ts" }
JSON
cat > node_modules/tinyfmt/index.d.ts <<'TS'
/** Pads `s` on the left to `width` characters. */
export declare function padLeft(s: string, width: number): string;
TS
cat > node_modules/tinyfmt/index.js <<'JS'
export function padLeft(s, width) { return s.padStart(width); }
JS
cat > src/models.ts <<'TS'
/** Domain models. */
export interface Named {
  name: string;
}

/** A person who can log in. */
export class User implements Named {
  constructor(public name: string, public age: number = 0) {}

  /** Return a greeting for another user. */
  greet(other: User): string {
    return `Hello ${other.name}, I am ${this.name}`;
  }

  birthday(): void {
    this.age += 1;
  }
}

export function makeUser(name: string): User {
  return new User(name);
}

export const MAX_USERS = 100;
TS
cat > src/jsx.d.ts <<'TS'
declare namespace JSX {
  interface IntrinsicElements { [name: string]: Record<string, unknown> }
}
TS
cat > src/service.ts <<'TS'
import { padLeft } from "tinyfmt";
import { User, makeUser } from "./models";
import { add } from "./util.js";

export class UserService {
  users: User[] = [];

  add(name: string): User {
    const user = makeUser(name);
    this.users.push(user);
    return user;
  }

  exportNames(): string {
    return JSON.stringify(this.users.map(u => u.name));
  }

  label(u: User): string {
    return padLeft(u.name, 10);
  }
}

export function main(): void {
  const svc = new UserService();
  const alice = svc.add("alice");
  const bob = svc.add("bob");
  console.log(alice.greet(bob));
  const count: number = "three";
  undefinedName.call();
}
TS
cat > src/view.tsx <<'TS'
import { User } from "./models";

export function card(u: User) {
  return <div className="card">{u.name}</div>;
}
TS
cat > src/util.js <<'JS'
// @ts-check
/**
 * Adds two numbers.
 * @param {number} a
 * @param {number} b
 */
export function add(a, b) {
  return a + b;
}

export const total = add(1, "2");
JS
git add -A src tsconfig.json package.json && git commit -qm init
