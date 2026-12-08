// The handle for tinkering in the console and for tests: only there with ?debug in the address (see flow.ts).
interface Window {
  derby?: import('./flow.ts').DerbyDebug;
  /** What the screen shows, read only, in every build: for tests in a host's frame (see flow.ts). */
  derbyProbe?: () => import('./flow.ts').DerbyProbe;
}
// true in the zirbel build only (tools/build.ts --zirbel): the online mode looks for a hub there.
declare const __ZIRBEL__: boolean;
