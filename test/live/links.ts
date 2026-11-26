/**
 * The live multiplayer scenarios play against a host that serves dist/zirbel/derby01 with the net
 * module (/.skalet/net.js) and has a space open for it. They take the space's members' links on the
 * command line, one for each page or connection they open: the game's page address with that member's
 * ticket in its fragment (http://…/derby01/index.html#skalet.space=…&skalet.ticket=…). A page of its
 * own joins the space its address names.
 */

/** The first count member links on the command line; without enough, the usage, and an exit. */
export function memberLinks(count: number, usage: string): string[] {
  const links = process.argv.slice(2).filter((arg) => /#(?:.*&)?skalet\.space=/.test(arg));
  if (links.length < count) {
    console.error(usage);
    process.exit(2);
  }
  return links.slice(0, count);
}

/** A member's link with the page's own query (debug, autostart, map) before its fragment. */
export function withQuery(link: string, query: string): string {
  const at = link.indexOf('#');
  const base = at < 0 ? link : link.slice(0, at),
    fragment = at < 0 ? '' : link.slice(at);
  return `${base}${base.includes('?') ? '&' : '?'}${query}${fragment}`;
}
