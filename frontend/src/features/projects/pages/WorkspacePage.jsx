import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { ArrowLeft, LoaderCircle, RotateCcw } from 'lucide-react'
import { Link, useLocation, useParams } from 'react-router'
import { filesApi } from '@/shared/service/filesService.js'
import { projectsApi } from '@/shared/service/projectService.js'
import { LoadingScreen } from '@/components/LoadingScreen.jsx'
import { WorkspaceHeader } from '../components/WorkspaceHeader.jsx'

const ChatPanel = lazy(() => import('@/features/chat/pages/ChatPanel.jsx'))
const CodeEditorPane = lazy(() => import('@/components/CodeEditorPane.jsx'))
const FileExplorer = lazy(() => import('@/components/FileExplorer.jsx'))
const PreviewPane = lazy(() =>
  import('@/components/PreviewPane.jsx').then((mod) => ({
    default: mod.PreviewPane,
  })),
)

function PaneFallback() {
  return (
    <div className="grid h-full min-h-0 place-items-center bg-ide-shell text-xs text-zinc-500">
      <LoaderCircle className="size-4 animate-spin" />
    </div>
  )
}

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
  const tabsRef = useRef(tabs)
  useEffect(() => {
    tabsRef.current = tabs
  }, [tabs])
  const [activePath, setActivePath] = useState(null)
  const [isSaving, setIsSaving] = useState(false)
  const [mode, setMode] = useState('code')
  const [previewRefreshKey, setPreviewRefreshKey] = useState(0)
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

        // Ensure the pod is running in Kubernetes
        launchPromise.current ??= projectsApi.launch(projectId)
        currentProject = await launchPromise.current
        if (active) setProject(currentProject)

        const currentRuntimeId = currentProject.runtimeId || entityId(currentProject)
        if (!currentRuntimeId) {
          throw new Error('Project runtime could not be assigned.')
        }

        // Poll until the pod is ready and the file-server container responds
        let ready = false
        let treePaths = []
        for (let attempt = 0; attempt < 60; attempt += 1) {
          if (!active) return
          try {
            treePaths = await filesApi.tree(currentRuntimeId)
            ready = true
            break
          } catch (treeError) {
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
    const targetPath = path || activePath
    if (!targetPath || !runtimeId) return

    const tab = tabsRef.current.find((item) => item.path === targetPath)
    if (!tab) return

    setIsSaving(true)
    setFileError('')
    try {
      await filesApi.update(runtimeId, { [targetPath]: tab.content })
      setTabs((current) =>
        current.map((item) =>
          item.path === targetPath ? { ...item, isDirty: false } : item,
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
      <LoadingScreen
        label={`Starting ${project?.title || 'workspace'}...`}
        sublabel="Waiting for project container & file server to become ready (~15-30s)"
      />
    )
  }

  if (startupError || !project) {
    return (
      <main className="grid min-h-svh place-items-center bg-ide-shell px-5 text-center text-white">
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
  const iframeSrc = import.meta.env.DEV && runtimeId ? `/preview/${encodeURIComponent(runtimeId)}/` : previewUrl

  async function handleFilesChanged({ filesModified = true } = {}) {
    if (!filesModified) return

    let latestPaths = filePaths
    if (runtimeId) {
      setFileError('')
      try {
        latestPaths = await filesApi.tree(runtimeId)
        setFilePaths(latestPaths)
      } catch (requestError) {
        setFileError(requestError.message)
      }
    }

    const cleanOpenPaths = tabsRef.current
      .filter((tab) => !tab.isDirty && latestPaths.includes(tab.path))
      .map((tab) => tab.path)

    if (cleanOpenPaths.length > 0 && runtimeId) {
      try {
        const files = await filesApi.read(runtimeId, cleanOpenPaths)
        if (files) {
          setTabs((current) =>
            current.map((tab) =>
              !tab.isDirty && files[tab.path] !== undefined
                ? { ...tab, content: files[tab.path] }
                : tab,
            ),
          )
        }
      } catch {
        // Ignore read error if files changed concurrently
      }
    }

    setPreviewRefreshKey((key) => key + 1)
  }

  async function handleRenameProject(newTitle) {
    const updated = await projectsApi.rename(projectId, newTitle)
    setProject(updated)
  }

  return (
    <main className="workspace-shell h-svh overflow-hidden bg-ide-shell text-white">
      <WorkspaceHeader
        project={project}
        onRenameProject={handleRenameProject}
        showLeftPanel={showLeftPanel}
        onToggleLeftPanel={() => setShowLeftPanel((prev) => !prev)}
        showRightPanel={showRightPanel}
        onToggleRightPanel={() => setShowRightPanel((prev) => !prev)}
        mode={mode}
        onToggleMode={() => setMode((current) => (current === 'code' ? 'preview' : 'code'))}
      />

      <div className={`workspace-grid h-[calc(100svh-var(--ide-header-height))] ${!showRightPanel ? 'workspace-grid--single !grid-cols-1' : ''}`}>
        <div className="h-full min-h-0 min-w-0">
          {mode === 'code' ? (
            <div className={`workspace-code-grid h-full ${!showLeftPanel ? 'workspace-code-grid--single !grid-cols-1' : ''}`}>
              {showLeftPanel && (
                <Suspense fallback={<PaneFallback />}>
                  <FileExplorer
                    runtimeId={runtimeId}
                    filePaths={filePaths}
                    activePath={activePath}
                    onOpen={openFile}
                    onRefresh={refreshFiles}
                    onRelocate={relocateOpenPaths}
                    onRemove={removeOpenPaths}
                    projectName={project?.title || "Auren"}
                  />
                </Suspense>
              )}
              <Suspense fallback={<PaneFallback />}>
                <CodeEditorPane
                  tabs={tabs}
                  activePath={activePath}
                  onSelect={setActivePath}
                  onClose={closeFile}
                  onChange={changeFile}
                  onSave={saveFile}
                  isSaving={isSaving}
                />
              </Suspense>
            </div>
          ) : (
            <Suspense fallback={<PaneFallback />}>
              <PreviewPane previewUrl={previewUrl} iframeSrc={iframeSrc} refreshKey={previewRefreshKey} />
            </Suspense>
          )}
        </div>
        {showRightPanel && (
          <Suspense fallback={<PaneFallback />}>
            <ChatPanel
              projectId={projectId}
              project={project}
              initialPrompt={location.state?.initialPrompt}
              onFilesChanged={handleFilesChanged}
            />
          </Suspense>
        )}
      </div>
    </main>
  )
}

export default WorkspacePage
