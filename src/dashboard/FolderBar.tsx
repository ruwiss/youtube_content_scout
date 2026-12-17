import { useState } from 'react'
import type { ChannelFolder } from '../shared/types'
import { t } from '../shared/i18n'
import { ConfirmDialog } from './ConfirmDialog'
import { Menu } from './VideoToolbar'

interface Props {
  folders: ChannelFolder[]
  /** Channels per folder id */
  counts: Map<string, number>
  folderId: string
  onPick: (id: string) => void
  /** Resolve to false when the name was refused; the form stays open. */
  onAdd: (name: string) => Promise<boolean>
  onRename: (name: string) => Promise<boolean>
  onRemove: () => void
}

/** Folder tabs of the Custom section with create, rename and delete. */
export function FolderBar({ folders, counts, folderId, onPick, onAdd, onRename, onRemove }: Props) {
  const copy = t()
  const [form, setForm] = useState<'add' | 'rename' | null>(null)
  const [draft, setDraft] = useState('')
  const [confirming, setConfirming] = useState(false)
  const current = folders.find((f) => f.id === folderId)
  /** Where the channels go when the current folder is deleted. */
  const fallback = folders.find((f) => f.id !== folderId)

  const close = () => {
    setForm(null)
    setDraft('')
  }

  return (
    <div className="folder-bar">
      <div className="view-tabs" role="group" aria-label={copy.foldersAria}>
        {folders.map((f) => (
          <button
            key={f.id}
            type="button"
            className={`view-tab ${f.id === folderId ? 'is-active' : ''}`}
            aria-pressed={f.id === folderId}
            onClick={() => {
              close()
              onPick(f.id)
            }}
          >
            {f.name} <span className="rail-count">{counts.get(f.id) ?? 0}</span>
          </button>
        ))}
      </div>
      {form ? (
        <form
          className="bulk-tag"
          onSubmit={(e) => {
            e.preventDefault()
            void (form === 'add' ? onAdd(draft) : onRename(draft)).then((ok) => {
              if (ok) close()
            })
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') close()
          }}
        >
          <input
            className="search"
            autoFocus
            value={draft}
            maxLength={40}
            placeholder={copy.folderNamePlaceholder}
            aria-label={copy.folderNamePlaceholder}
            onChange={(e) => setDraft(e.target.value)}
          />
          <button className="btn btn-primary" type="submit" disabled={!draft.trim()}>
            {form === 'add' ? copy.folderCreate : copy.folderSave}
          </button>
          <button className="btn btn-ghost" type="button" onClick={close}>
            {copy.dismiss}
          </button>
        </form>
      ) : (
        <button className="btn btn-ghost" type="button" onClick={() => setForm('add')}>
          {copy.folderNew}
        </button>
      )}
      {current ? (
        <div className="toolbar-end">
          <Menu label={copy.folderMenu}>
            {(closeMenu) => (
              <>
                <button
                  type="button"
                  className="menu-item"
                  onClick={() => {
                    setDraft(current.name)
                    setForm('rename')
                    closeMenu()
                  }}
                >
                  {copy.folderRename}
                </button>
                <button
                  type="button"
                  className="menu-item"
                  disabled={!fallback}
                  title={fallback ? undefined : copy.folderLast}
                  onClick={() => {
                    setConfirming(true)
                    closeMenu()
                  }}
                >
                  {copy.folderDelete}
                </button>
              </>
            )}
          </Menu>
        </div>
      ) : null}
      {confirming && current && fallback ? (
        <ConfirmDialog
          title={copy.folderDeleteTitle(current.name)}
          confirmLabel={copy.folderDelete}
          onCancel={() => setConfirming(false)}
          onConfirm={() => {
            setConfirming(false)
            onRemove()
          }}
        >
          {copy.folderDeleteBody(fallback.name)}
        </ConfirmDialog>
      ) : null}
    </div>
  )
}
