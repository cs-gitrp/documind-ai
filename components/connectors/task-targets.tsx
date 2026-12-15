'use client'

import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'
import { getGithubRepos, getJiraProjects, getJiraSites, getLinearTeams, type TaskTarget } from '@/lib/api'

/**
 * Where a Linear issue, Jira task or GitHub issue goes: the team, the site and project, or the repository. Loaded when a dialog opens
 * on that app; shared by "Send" on action items and "Save to…" on answers.
 */
export function useTaskTargets(app: string, open: boolean) {
  const [teams, setTeams] = useState<TaskTarget[] | null>(null)
  const [sites, setSites] = useState<TaskTarget[] | null>(null)
  const [projects, setProjects] = useState<{ key: string; name: string }[] | null>(null)
  const [repos, setRepos] = useState<{ id: string; name: string; private: boolean }[] | null>(null)
  const [repo, setRepo] = useState('')
  const [team, setTeam] = useState('')
  const [site, setSite] = useState('')
  const [project, setProject] = useState('')
  const [loadError, setLoadError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setLoadError(null)
    if (app === 'linear' && teams === null) {
      getLinearTeams()
        .then((r) => {
          setTeams(r.teams)
          setTeam((t) => t || r.teams[0]?.id || '')
        })
        .catch((e) => setLoadError(e instanceof Error ? e.message : 'Couldn’t list your Linear teams'))
    }
    if (app === 'github' && repos === null) {
      getGithubRepos()
        .then((r) => {
          setRepos(r.repos)
          setRepo((x) => x || r.repos[0]?.id || '')
        })
        .catch((e) => setLoadError(e instanceof Error ? e.message : 'Couldn’t list your GitHub repositories'))
    }
    if (app === 'atlassian' && sites === null) {
      getJiraSites()
        .then((r) => {
          setSites(r.sites)
          setSite((s) => s || r.sites[0]?.id || '')
        })
        .catch((e) => setLoadError(e instanceof Error ? e.message : 'Couldn’t list your Jira sites'))
    }
  }, [open, app, teams, sites, repos])

  useEffect(() => {
    if (app !== 'atlassian' || !site) return
    setProjects(null)
    getJiraProjects(site)
      .then((r) => {
        setProjects(r.projects)
        setProject(r.projects[0]?.key || '')
      })
      .catch((e) => setLoadError(e instanceof Error ? e.message : 'Couldn’t list the Jira projects'))
  }, [app, site])

  const ready = app === 'linear' ? !!team : app === 'atlassian' ? !!(site && project) : app === 'github' ? !!repo : true
  const body = app === 'linear' ? { team } : app === 'atlassian' ? { site, project } : app === 'github' ? { repo } : {}
  return { teams, sites, projects, repos, team, setTeam, site, setSite, project, setProject, repo, setRepo, loadError, ready, body }
}

export const fieldClass = 'h-10 w-full rounded-lg border border-input bg-card px-3 text-base outline-none focus-visible:border-ink/40 sm:text-sm'

/** The team picker (Linear), the repository picker (GitHub) or the site and project pickers (Jira). */
export function TaskTargetFields({ app, t }: { app: string; t: ReturnType<typeof useTaskTargets> }) {
  if (app === 'github') {
    return (
      <label className="block text-xs font-medium text-muted-foreground">
        Repository
        <select value={t.repo} onChange={(e) => t.setRepo(e.target.value)} className={cn(fieldClass, 'mt-1')} disabled={!t.repos}>
          {!t.repos && <option>Loading…</option>}
          {t.repos?.length === 0 && <option value="">No repositories with issues</option>}
          {t.repos?.map((r) => <option key={r.id} value={r.id}>{r.name}{r.private ? ' (private)' : ''}</option>)}
        </select>
      </label>
    )
  }
  if (app === 'linear') {
    return (
      <label className="block text-xs font-medium text-muted-foreground">
        Team
        <select value={t.team} onChange={(e) => t.setTeam(e.target.value)} className={cn(fieldClass, 'mt-1')} disabled={!t.teams}>
          {!t.teams && <option>Loading…</option>}
          {t.teams?.map((x) => <option key={x.id} value={x.id}>{x.name}{x.key ? ` (${x.key})` : ''}</option>)}
        </select>
      </label>
    )
  }
  if (app !== 'atlassian') return null
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <label className="block text-xs font-medium text-muted-foreground">
        Site
        <select value={t.site} onChange={(e) => t.setSite(e.target.value)} className={cn(fieldClass, 'mt-1')} disabled={!t.sites}>
          {!t.sites && <option>Loading…</option>}
          {t.sites?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </label>
      <label className="block text-xs font-medium text-muted-foreground">
        Project
        <select value={t.project} onChange={(e) => t.setProject(e.target.value)} className={cn(fieldClass, 'mt-1')} disabled={!t.projects}>
          {!t.projects && <option>Loading…</option>}
          {t.projects?.map((p) => <option key={p.key} value={p.key}>{p.name} ({p.key})</option>)}
        </select>
      </label>
    </div>
  )
}
