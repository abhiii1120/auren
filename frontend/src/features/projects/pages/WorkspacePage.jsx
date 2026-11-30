import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, LoaderCircle, RotateCcw } from 'lucide-react'
import { Link, useLocation, useParams } from 'react-router'
import { filesApi } from '@/shared/service/filesService.js'
import { projectsApi } from '@/shared/service/projectService.js'
import { Brand } from '@/components/ui/Brand.jsx'
import { WorkspaceHeader } from '../components/WorkspaceHeader.jsx'
import { ChatPanel } from '@/features/chat/pages/ChatPanel.jsx'
import { CodeEditorPane } from '@/components/CodeEditorPane.jsx'
import { FileExplorer } from '@/components/FileExplorer.jsx'
import { PreviewPane } from '@/components/PreviewPane.jsx'

function entityId(entity) {
  return entity?._id || entity?.id
}

function wait(duration) {
  return new Promise((resolve) => window.setTimeout(resolve, duration))
}

export function WorkspacePage() {
  const { projectId } = useParams()
  const location = useLocation()
  const launchPromise = useRef(null)
  const initialProject = entityId(location.state?.project) === projectId
    ? location.state.project
    : null
  const [project, setProject] = useState(initialProject)
  const [isStarting, setIsStarting] = useState(true)
  const [startupError, setStartupError] = useState('')
  const [filePaths, setFilePaths] = useState([])
  const [fileError, setFileError] = useState('')
  const [tabs, setTabs] = useState([])
  const [activePath, setActivePath] = useState(null)
  const [isSaving, setIsSaving] = useState(false)
  const [mode, setMode] = useState('code')
  const [showLeftPanel, setShowLeftPanel] = useState(true)
  const [showRightPanel, setShowRightPanel] = useState(true)
  const runtimeId = project?.runtimeId

  useEffect(() => {
    let active = true

    async function findProject() {
      if (initialProject) return initialProject
      const projects = await projectsApi.list()
      return projects.find((item) => entityId(item) === projectId)
    }

    async function prepareWorkspace() {
      setStartupError('')
      setIsStarting(true)

      try {
        let currentProject = await findProject()
        if (!currentProject) throw new Error('Project not found.')
        if (active) setProject(currentProject)

        // Launch if the project is not yet running or missing runtimeId
        if (!currentProject.runtimeId || currentProject.status !== 'running') {
          launchPromise.current ??= projectsApi.launch(projectId)
          currentProject = await launchPromise.current
          if (active) setProject(currentProject)
        }

        const currentRuntimeId = currentProject.runtimeId || entityId(currentProject)
        if (!currentRuntimeId) {
          throw new Error('Project runtime could not be assigned.')
        }

        // Poll until the pod is running and the file-server container responds
        let ready = false
        let treePaths = []
        for (let attempt = 0; attempt < 60; attempt += 1) {
          if (!active) return
          try {
            treePaths = await filesApi.tree(currentRuntimeId)
            ready = true
            break
          } catch (treeError) {
            // If the pod was killed / dead on first try, trigger launch to rebuild it
            if (attempt === 0) {
              try {
                const relaunched = await projectsApi.launch(projectId)
                if (active && relaunched) setProject(relaunched)
              } catch (_) {
                // Ignore if launch is already in progress
              }
            }
            await wait(2000)
          }
        }

        if (!ready) {
          throw new Error('The project environment took too long to become ready. Please retry.')
        }

        if (active) {
          setFilePaths(treePaths)
          setProject(currentProject)
          setIsStarting(false)
        }
      } catch (requestError) {
        if (active) {
          setStartupError(requestError.message || 'Failed to start workspace.')
          setIsStarting(false)
        }
      }
    }

    prepareWorkspace()
    return () => {
      active = false
    }
  }, [initialProject, projectId])

  useEffect(() => {
    if (!runtimeId || isStarting) return undefined
    let active = true

    filesApi
      .tree(runtimeId)
      .then((paths) => {
        if (active) setFilePaths(paths)
      })
      .catch((requestError) => {
        if (active) setFileError(requestError.message)
      })

    return () => {
      active = false
    }
  }, [runtimeId, isStarting])

  async function refreshFiles() {
    if (!runtimeId) return
    setFileError('')
    try {
      setFilePaths(await filesApi.tree(runtimeId))
    } catch (requestError) {
      setFileError(requestError.message)
    }
  }

  async function openFile(path) {
    setActivePath(path)
    if (tabs.some((tab) => tab.path === path) || !runtimeId) return

    try {
      const files = await filesApi.read(runtimeId, [path])
      setTabs((current) =>
        current.some((tab) => tab.path === path)
          ? current
          : [...current, { path, content: files[path] || '', isDirty: false }],
      )
    } catch (requestError) {
      setFileError(requestError.message)
    }
  }

  function changeFile(path, content) {
    setTabs((current) =>
      current.map((tab) =>
        tab.path === path ? { ...tab, content, isDirty: true } : tab,
      ),
    )
  }

  async function saveFile(path) {
    const tab = tabs.find((item) => item.path === path)
    if (!tab || !runtimeId || !tab.isDirty) return

    setIsSaving(true)
    setFileError('')
    try {
      await filesApi.update(runtimeId, { [path]: tab.content })
      setTabs((current) =>
        current.map((item) =>
          item.path === path ? { ...item, isDirty: false } : item,
        ),
      )
    } catch (requestError) {
      setFileError(requestError.message)
    } finally {
      setIsSaving(false)
    }
  }

  function closeFile(path) {
    const tab = tabs.find((item) => item.path === path)
    if (tab?.isDirty && !window.confirm(`Close ${path} without saving?`)) return

    const nextTabs = tabs.filter((item) => item.path !== path)
    setTabs(nextTabs)
    if (activePath === path) {
      setActivePath(nextTabs.at(-1)?.path || null)
    }
  }

  function relocateOpenPaths(source, destination) {
    setTabs((current) =>
      current.map((tab) =>
        tab.path === source || tab.path.startsWith(`${source}/`)
          ? { ...tab, path: `${destination}${tab.path.slice(source.length)}` }
          : tab,
      ),
    )
    setActivePath((current) =>
      current && (current === source || current.startsWith(`${source}/`))
        ? `${destination}${current.slice(source.length)}`
        : current,
    )
  }

  function removeOpenPaths(source) {
    setTabs((current) =>
      current.filter(
        (tab) => tab.path !== source && !tab.path.startsWith(`${source}/`),
      ),
    )
    setActivePath((current) =>
      current && (current === source || current.startsWith(`${source}/`))
        ? null
        : current,
    )
  }

  if (isStarting) {
    return (
      <main className="grid min-h-svh place-items-center bg-[#0d0d11] text-white">
        <div className="flex flex-col items-center justify-center p-8 max-w-sm text-center">
          <LoaderCircle className="mb-5 size-8 animate-spin text-cyan-400" />
          <h2 className="text-base font-bold text-zinc-100">
            Starting {project?.title || 'workspace'}...
          </h2>
          <p className="mt-2 text-xs font-medium text-zinc-400">
            Waiting for project container & file server to become ready
          </p>
          <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1.5 text-[11px] text-zinc-400 backdrop-blur-md">
            <span className="size-2 rounded-full bg-cyan-400 animate-pulse" />
            <span>Provisioning pod (~15-30s)</span>
          </div>
        </div>
      </main>
    )
  }

  if (startupError || !project) {
    return (
      <main className="grid min-h-svh place-items-center bg-[#111116] px-5 text-center text-white">
        <div>
          <p className="text-lg font-extrabold">Workspace unavailable</p>
          <p className="mt-2 text-sm font-medium text-zinc-500">{startupError || 'Project not found.'}</p>
          <div className="mt-6 flex justify-center gap-3">
            <Link className="flex h-9 items-center gap-2 rounded border border-white/10 px-3 text-xs font-bold text-zinc-300 hover:bg-white/5" to="/projects">
              <ArrowLeft className="size-3.5" /> Projects
            </Link>
            <button className="flex h-9 items-center gap-2 rounded bg-cyan-700 px-3 text-xs font-extrabold hover:bg-cyan-600 cursor-pointer" type="button" onClick={() => window.location.reload()}>
              <RotateCcw className="size-3.5" /> Retry
            </button>
          </div>
        </div>
      </main>
    )
  }

  const previewUrl = project.previewUrl || (runtimeId ? `http://${runtimeId}.preview.localhost` : '')

  return (
    <main className="workspace-shell h-svh overflow-hidden bg-[#111116] text-white">
      <WorkspaceHeader
        project={project}
        showLeftPanel={showLeftPanel}
        onToggleLeftPanel={() => setShowLeftPanel((prev) => !prev)}
        showRightPanel={showRightPanel}
        onToggleRightPanel={() => setShowRightPanel((prev) => !prev)}
        mode={mode}
        onToggleMode={() => setMode((current) => (current === 'code' ? 'preview' : 'code'))}
      />

      <div className={`workspace-grid h-[calc(100svh-35px)] ${!showRightPanel ? '!grid-cols-1' : ''}`}>
        <div className="min-h-0 min-w-0">
          {mode === 'code' ? (
            <div className={`workspace-code-grid h-full ${!showLeftPanel ? '!grid-cols-1' : ''}`}>
              {showLeftPanel && (
                <FileExplorer
                  runtimeId={runtimeId}
                  filePaths={filePaths}
                  activePath={activePath}
                  onOpen={openFile}
                  onRefresh={refreshFiles}
                  onRelocate={relocateOpenPaths}
                  onRemove={removeOpenPaths}
                  projectName={project?.title || "loveable"}
                />
              )}
              <CodeEditorPane
                tabs={tabs}
                activePath={activePath}
                onSelect={setActivePath}
                onClose={closeFile}
                onChange={changeFile}
                onSave={saveFile}
                isSaving={isSaving}
              />
            </div>
          ) : (
            <PreviewPane previewUrl={previewUrl} />
          )}
        </div>
        {showRightPanel && (
          <ChatPanel
            projectId={projectId}
            project={project}
            initialPrompt={location.state?.initialPrompt}
          />
        )}
      </div>
    </main>
  )
}

export default WorkspacePage
