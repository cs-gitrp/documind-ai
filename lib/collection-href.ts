'use client'

import { useEffect, useState } from 'react'
import { listCollections } from './api'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** A collection's address: its name, then the start of its id (names can repeat and change; the id can't). */
export function collectionHref(c: { id: string; name: string }): string {
  const slug = c.name
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
    .replace(/-+$/, '')
  return `/collections/${slug ? `${slug}-` : ''}${c.id.slice(0, 8)}`
}

/** The id behind an address: a full id, or the short one at the end of a readable address. '' while it's looked up. */
export function useCollectionId(param: string): string {
  const [id, setId] = useState(UUID.test(param) ? param : '')
  useEffect(() => {
    if (UUID.test(param)) return setId(param)
    let live = true
    const short = param.slice(-8)
    listCollections()
      .then((all) => live && setId(all.find((c) => c.id.startsWith(short))?.id ?? param))
      .catch(() => live && setId(param))
    return () => {
      live = false
    }
  }, [param])
  return id
}
