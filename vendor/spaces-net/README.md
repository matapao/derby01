# The net module

A copy of the net module a host serves as `/.skalet/net.js` (MIT, see LICENSE), from commit 29df018 of the
repository that ships it:

- `net.js` is its bundle as served (`internal/webui/dist/net.js` there). The unit tests read and write messages with
  its `Reader` and `Writer`.
- `types/` holds the declarations emitted from its sources (`web/net` and `web/spaces` there), and `net.d.ts` names
  them, only so `tsc` can check the calls: the tsconfig maps `/.skalet/net.js` to `net.d.ts`.

The game imports `/.skalet/net.js` from whatever host serves it; this copy is never bundled. Refresh it when the net
module changes: copy `internal/webui/dist/net.js`, and emit the declarations again from that repository's root with
its own TypeScript:

```sh
tsc --ignoreConfig --declaration --emitDeclarationOnly --allowImportingTsExtensions --strict \
  --exactOptionalPropertyTypes --noUncheckedIndexedAccess --module nodenext --target es2024 \
  --lib es2024,dom,dom.iterable --skipLibCheck --rootDir web --outDir <this folder>/types web/net/index.ts
```
