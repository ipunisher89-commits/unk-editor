# Security Policy

## Supported versions

Security fixes are provided for the current release line: **1.4.x**.

## Reporting a vulnerability

Please report security issues privately through GitHub's **Security → Report a
vulnerability** flow for this repository. Do not open a public issue with
exploit details, personal data or access tokens.

Include the affected version, operating system, reproduction steps and a
description of the impact. If the issue involves a project file, create a
minimal synthetic example rather than sharing a real case.

## Design notes

- The local bridge listens only on `127.0.0.1` and requires a random token.
- The browser receives the token as an HttpOnly cookie.
- User projects, backups and bridge tokens are stored outside the application
  folder and are not part of this repository.
- Never commit `.unk` files, user media, `.env` files or credentials.

The built-in editor bundle in the repository is intended for local use.
Anyone deploying a modified server or site integration is responsible for its
own access control, TLS and backup configuration.
