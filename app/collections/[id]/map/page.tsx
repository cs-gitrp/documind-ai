'use client'

import { use, useEffect, useState } from 'react'
import { getCollection } from '@/lib/api'
import { useCollectionId } from '@/lib/collection-href'
import { CollectionMap } from '@/components/collections/collection-map'

/** 2.1 E2: the collection's concept map, full height. */
export default function CollectionMapPage({ params }: { params: Promise<{ id: string }> }) {
  const id = useCollectionId(use(params).id)
  const [name, setName] = useState('')
  useEffect(() => {
    if (!id) return
    getCollection(id)
      .then((c) => setName(c.name))
      .catch(() => {})
  }, [id])
  return (
    <div className="h-full">
      {id && <CollectionMap id={id} name={name} />}
    </div>
  )
}
