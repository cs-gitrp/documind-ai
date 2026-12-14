/** Dropbox's mark (an open box of four diamonds), for the import button. */
export function DropboxIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className ?? 'size-4'} aria-hidden="true">
      <path
        fill="#0061FE"
        d="M7.1 2.5 2 5.8l5.1 3.3 5-3.3-5-3.3Zm9.9 0-5 3.3 5 3.3 5.1-3.3L17 2.5ZM2 12.4l5.1 3.3 5-3.3-5-3.3L2 12.4Zm15-3.3-5 3.3 5 3.3 5.1-3.3L17 9.1ZM7.1 16.8l5 3.3 5-3.3-5-3.3-5 3.3Z"
      />
    </svg>
  )
}
