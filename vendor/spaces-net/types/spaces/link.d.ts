export interface Link {
    /** The space's id; null when the address has no space in it. */
    readonly space: string | null;
    readonly invite: string | null;
    readonly ticket: string | null;
    /** The address the link was read from. */
    readonly href: string;
}
/** Reads a link from an address's fragment. Throws for a skalet.space that is not a space's id. */
export declare function parseLink(href: string): Link;
export declare function socketUrl(link: string): string;
/** An HTTP address on the page's own front; relative where there is a page, so it stays same-origin. */
export declare function httpUrl(path: string, link: string): string;
/** The resume token this page holds for a space, or null. */
export declare function loadToken(space: string): string | null;
export declare function saveToken(space: string, token: string): void;
export declare function clearToken(space: string): void;
