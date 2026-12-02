import { Extension } from "@tiptap/core";

/**
 * Keeps a heading's id through editing.
 *
 * The contents list links to "#heading-id", and Tiptap's heading node drops
 * every attribute it does not know - so one save in the editor used to strip
 * the ids and leave every contents link pointing nowhere. The same ids mark
 * the article's fixed parts (lib/articles/article-blocks.ts: the TL;DR, the
 * contact card, Sources and Recommended). The sanitiser still decides which
 * ids survive (safe slugs only), and the publishing path repairs any that are
 * missing (lib/articles/toc.ts).
 */
export const HeadingIds = Extension.create({
  name: "headingIds",
  addGlobalAttributes() {
    return [
      {
        types: ["heading"],
        attributes: {
          id: {
            default: null,
            parseHTML: (element) => element.getAttribute("id"),
            renderHTML: (attributes) => (attributes.id ? { id: attributes.id } : {}),
          },
        },
      },
    ];
  },
});
