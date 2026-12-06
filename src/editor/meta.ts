/** The preset fields edited outside the timeline. */
export interface EditorMeta {
  name: string
  subName: string
  description: string
  public: boolean
}

export const sameMeta = (a: EditorMeta, b: EditorMeta): boolean =>
  a.name === b.name &&
  a.subName === b.subName &&
  a.description === b.description &&
  a.public === b.public
