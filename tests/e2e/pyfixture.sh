#!/bin/sh
# Builds the Python fixture for lsp.mjs at $1: a package with cross-file imports, deliberate
# errors, and a .venv with `requests` installed and a .venv2 with `pyjokes` (needs uv).
set -eu
dir="$1"
rm -rf "$dir"; mkdir -p "$dir/app"; cd "$dir"
git init -q -b main; git config user.email t@t; git config user.name t
cat > app/models.py <<'PY'
"""Domain models."""
from dataclasses import dataclass


@dataclass
class User:
    """A person who can log in."""

    name: str
    age: int = 0

    def greet(self, other: "User") -> str:
        """Return a greeting for another user."""
        return f"Hello {other.name}, I am {self.name}"

    def birthday(self) -> None:
        self.age += 1


def make_user(name: str) -> User:
    return User(name=name)
PY
cat > app/service.py <<'PY'
import json
import requests
from app.models import User, make_user


class UserService:
    def __init__(self) -> None:
        self.users: list[User] = []

    def add(self, name: str) -> User:
        user = make_user(name)
        self.users.append(user)
        return user

    def export(self) -> str:
        return json.dumps([u.name for u in self.users])

    def fetch(self, url: str) -> int:
        return requests.get(url).status_code


def main() -> None:
    svc = UserService()
    alice = svc.add("alice")
    bob = svc.add("bob")
    print(alice.greet(bob))
    count: int = "three"
    undefined_name.call()
PY
: > app/__init__.py
uv venv -q .venv
uv pip install -q --python .venv/bin/python requests
# a second environment with a package the first lacks, for the interpreter-switch check
uv venv -q .venv2
uv pip install -q --python .venv2/bin/python pyjokes
git add app && git commit -qm init
