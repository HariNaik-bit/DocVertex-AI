
import { useEffect, useRef } from 'react'

export default function ConfirmDialog({ title, description, action, cancel, confirm }) {
  const dialog = useRef(null)

  useEffect(() => {
    const element = dialog.current
    const opener = document.activeElement
    if (element.showModal) element.showModal()
    else element.setAttribute('open', '')
    element.querySelector('button')?.focus()
    return () => {
      if (element.open) element.close?.()
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus()
    }
  }, [])

  return <dialog className="panel confirm-dialog" ref={dialog} aria-labelledby="confirm-title" aria-describedby="confirm-description"
    onCancel={event => { event.preventDefault(); cancel() }}>
    <h2 id="confirm-title">{title}</h2>
    <p id="confirm-description" className="muted">{description}</p>
    <div className="actions">
      <button type="button" className="button secondary" onClick={cancel}>Cancel</button>
      <button type="button" className="button danger-button" onClick={confirm}>{action}</button>
    </div>
  </dialog>
}
