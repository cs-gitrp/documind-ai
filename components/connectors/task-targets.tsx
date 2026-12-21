'use client'

import { useEffect, useState } from 'react'
import { getGithubRepos, getJiraProjects, getJiraSites, getLinearTeams, type TaskTarget } from '@/lib/api'
import { Choice } from '@/components/ui/choice'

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
      <div className="block text-xs font-medium text-muted-foreground">
        Repository
        <Choice
          label="Repository"
          className="mt-1 font-normal text-foreground"
          value={t.repo}
          onChange={t.setRepo}
          disabled={!t.repos?.length}
          placeholder={t.repos ? 'No repositories with issues' : 'Loading…'}
          options={(t.repos ?? []).map((r) => ({ value: r.id, label: r.name + (r.private ? ' (private)' : '') }))}
        />
      </div>
    )
  }
  if (app === 'linear') {
    return (
      <div className="block text-xs font-medium text-muted-foreground">
        Team
        <Choice
          label="Team"
          className="mt-1 font-normal text-foreground"
          value={t.team}
          onChange={t.setTeam}
          disabled={!t.teams?.length}
          placeholder={t.teams ? 'No teams' : 'Loading…'}
          options={(t.teams ?? []).map((x) => ({ value: x.id, label: x.name + (x.key ? ` (${x.key})` : '') }))}
        />
      </div>
    )
  }
  if (app !== 'atlassian') return null
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <div className="block text-xs font-medium text-muted-foreground">
        Site
        <Choice
          label="Site"
          className="mt-1 font-normal text-foreground"
          value={t.site}
          onChange={t.setSite}
          disabled={!t.sites?.length}
          placeholder={t.sites ? 'No sites' : 'Loading…'}
          options={(t.sites ?? []).map((s) => ({ value: s.id, label: s.name }))}
        />
      </div>
      <div className="block text-xs font-medium text-muted-foreground">
        Project
        <Choice
          label="Project"
          className="mt-1 font-normal text-foreground"
          value={t.project}
          onChange={t.setProject}
          disabled={!t.projects?.length}
          placeholder={t.projects ? 'No projects' : 'Loading…'}
          options={(t.projects ?? []).map((p) => ({ value: p.key, label: `${p.name} (${p.key})` }))}
        />
      </div>
    </div>
  )
}
