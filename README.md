<div align="center">

<img src="assets/mistral-vibe-logo.png" alt="pi-mistral" width="96" />

# pi-mistral

**Your Mistral Vibe subscription**, inside Pi.

[npm](https://www.npmjs.com/package/pi-mistral) ·
[GitHub](https://github.com/sting-lon/pi-mistral) ·
[Issues](https://github.com/sting-lon/pi-mistral/issues)

</div>

<br />

## Install

```bash
pi install npm:pi-mistral
```

## Login

```text
/login mistral-vibe
```

Choose **Sign in with an account**. The browser opens the Mistral sign-in page, and Pi waits
until you approve it.

Pi stores the key in its credential store. To replace the key, run `/login mistral-vibe` again.

## Models

Run `/model` and pick a `mistral-vibe/*` entry.

The list comes from Mistral's live Vibe catalog for your account, so new models appear without
a plugin update. Models your plan does not include are hidden. Until the catalog has loaded
once, a short built-in list is shown instead.

## Troubleshooting

- If `/model` shows no `mistral-vibe` entries, run `/login mistral-vibe` first.
- The Vibe CLI version reported to Mistral is looked up on pypi.org at startup when reachable.
  An unreachable pypi.org is not an error: the provider falls back to a pinned version.
- If requests fail with an authentication error, Mistral revoked the key. Run
  `/login mistral-vibe` again.
- If the browser sign-in reports that it expired, start `/login mistral-vibe` again; the
  sign-in deadline is set by Mistral and cannot be extended.

## Uninstall

```bash
pi remove npm:pi-mistral
```

## Credits

pi-mistral speaks the same sign-in and request-attribution protocol as
[Mistral Vibe](https://github.com/mistralai/mistral-vibe), which is licensed under the
Apache License 2.0. The derived portions are listed in [NOTICE](NOTICE).

