import type { NoteFolder } from './types'

export interface FolderTreeRow {
  folder: NoteFolder
  depth: number
  parentName: string | null
}

export function flattenFolders(folders: NoteFolder[]): NoteFolder[] {
  return folders.flatMap(folder => [folder, ...flattenFolders(folder.subfolders)])
}

export function findFolder(folders: NoteFolder[], id: string | null): NoteFolder | null {
  if (!id) return null
  for (const folder of folders) {
    if (folder.id === id) return folder
    const nested = findFolder(folder.subfolders, id)
    if (nested) return nested
  }
  return null
}

export function findFolderByNoteId(folders: NoteFolder[], noteId: string): NoteFolder | null {
  for (const folder of folders) {
    if (folder.notes.some(note => note.id === noteId)) return folder
    const nested = findFolderByNoteId(folder.subfolders, noteId)
    if (nested) return nested
  }
  return null
}

export function folderRows(folders: NoteFolder[], depth = 0, parentName: string | null = null): FolderTreeRow[] {
  return folders.flatMap(folder => [
    { folder, depth, parentName },
    ...folderRows(folder.subfolders, depth + 1, folder.name)
  ])
}
