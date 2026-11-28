import { lazy, Suspense, useCallback, useEffect, useMemo } from 'react'
import { AssetLoaderContext } from './components/markdown/assetContext'
import { AppDataProvider, useAppData } from './state/AppDataProvider'
import { ToastProvider } from './components/ui/Toast'
import { DialogProvider } from './components/ui/Dialog'
import { AppShell } from './components/layout/AppShell'
import { parseHash, useHash, type Route } from './router/hashRouter'
import { editNoteKey, nextNewNoteKey } from './router/editorKeys'
import { StorageNotices } from './features/data/StorageNotices'
import { AutoBackupRunner } from './features/data/autoBackupState'
import { SyncRunner } from './features/data/syncState'
import { UpdatePrompt } from './pwa/UpdatePrompt'
import { NotFoundPage } from './features/home/NotFoundPage'
import { TodayPage } from './features/today/TodayPage'

// Trang Hôm nay nằm trong gói chính; các trang khác được tách gói, chỉ tải khi mở.
const NotebookSection = lazy(() => import('./features/notes/NotebookSection').then((m) => ({ default: m.NotebookSection })))
const RoadmapSection = lazy(() => import('./features/roadmap/RoadmapSection').then((m) => ({ default: m.RoadmapSection })))
const SkillsSection = lazy(() => import('./features/skills/SkillsSection').then((m) => ({ default: m.SkillsSection })))
const WorkflowsSection = lazy(() => import('./features/workflows/WorkflowsSection').then((m) => ({ default: m.WorkflowsSection })))
const DataSection = lazy(() => import('./features/data/DataSection').then((m) => ({ default: m.DataSection })))
const ResourcesPage = lazy(() => import('./features/resources/ResourcesPage').then((m) => ({ default: m.ResourcesPage })))
const TrashPage = lazy(() => import('./features/trash/TrashPage').then((m) => ({ default: m.TrashPage })))
const NoteDetailPage = lazy(() => import('./features/notes/NoteDetailPage').then((m) => ({ default: m.NoteDetailPage })))
const NoteEditorPage = lazy(() => import('./features/notes/NoteEditorPage').then((m) => ({ default: m.NoteEditorPage })))
const SkillDetailPage = lazy(() => import('./features/skills/SkillDetailPage').then((m) => ({ default: m.SkillDetailPage })))
const SkillEditorPage = lazy(() => import('./features/skills/SkillEditorPage').then((m) => ({ default: m.SkillEditorPage })))
const WorkflowDetailPage = lazy(() => import('./features/workflows/WorkflowDetailPage').then((m) => ({ default: m.WorkflowDetailPage })))
const WorkflowEditorPage = lazy(() => import('./features/workflows/WorkflowEditorPage').then((m) => ({ default: m.WorkflowEditorPage })))
const ReviewPage = lazy(() => import('./features/review/ReviewPage').then((m) => ({ default: m.ReviewPage })))
const TopicPage = lazy(() => import('./features/roadmap/TopicPage').then((m) => ({ default: m.TopicPage })))
const CapturePage = lazy(() => import('./features/capture/CapturePage').then((m) => ({ default: m.CapturePage })))

function Page({ route, newNoteKey }: { route: Route; newNoteKey: string }) {
  switch (route.name) {
    case 'page':
      switch (route.page) {
        case 'today':
          return <TodayPage />
        case 'notes':
          return <NotebookSection query={route.query} />
        case 'review':
          return <ReviewPage />
        case 'resources':
          return <ResourcesPage query={route.query} />
        case 'roadmap':
          return <RoadmapSection highlightTopicId={route.query.get('topic')} />
        case 'skills':
          return <SkillsSection query={route.query} />
        case 'workflows':
          return <WorkflowsSection />
        case 'trash':
          return <TrashPage />
        case 'data':
          return <DataSection />
      }
      break
    case 'note-new':
      return <NoteEditorPage key={newNoteKey} instanceKey={newNoteKey} noteId={null} topicId={route.query.get('topic')} resourceId={route.query.get('resource')} />
    case 'note':
      return <NoteDetailPage key={route.id} noteId={route.id} />
    case 'note-edit': {
      const key = editNoteKey(route.id)
      return <NoteEditorPage key={key} instanceKey={key} noteId={route.id} topicId={null} />
    }
    case 'topic':
      return <TopicPage key={route.id} topicId={route.id} />
    case 'skill-new':
      return <SkillEditorPage key="new" skillId={null} />
    case 'skill':
      return <SkillDetailPage key={route.id} skillId={route.id} />
    case 'skill-edit':
      return <SkillEditorPage key={route.id} skillId={route.id} />
    case 'workflow-new':
      return <WorkflowEditorPage key="new" workflowId={null} />
    case 'workflow':
      return <WorkflowDetailPage key={route.id} workflowId={route.id} />
    case 'workflow-edit':
      return <WorkflowEditorPage key={route.id} workflowId={route.id} />
    case 'capture':
      return <CapturePage />
    case 'not-found':
      return <NotFoundPage path={route.path} />
  }
  return null
}

function Shell() {
  const hash = useHash()
  const route = useMemo(() => parseHash(hash), [hash])
  // Mỗi lần mở "Ghi chú mới" (đổi hash) có trình soạn mới; đổi sang /edit sau tự lưu thì giữ nguyên (xem editorKeys).
  const newNoteKey = useMemo(() => nextNewNoteKey(), [hash])
  const { ready, env } = useAppData()
  // Ảnh trong ghi chú (asset:<id>) đọc từ store assets của IndexedDB; không có kho thì không nạp.
  const loadAsset = useCallback(async (id: string) => {
    if (!env.store) return null
    const [asset] = await env.store.readAssets([id])
    return asset?.blob ?? null
  }, [env])

  // Đổi trang thì cuộn lên đầu (bộ lọc trong cùng trang không đổi khóa này).
  // Ghi chú mới vừa tự lưu (URL đổi sang /edit nhưng vẫn là trình soạn đó) thì KHÔNG cuộn lên đầu.
  const pageKey =
    route.name === 'page'
      ? `page:${route.page}`
      : route.name === 'note-new'
        ? newNoteKey
        : route.name === 'note-edit'
          ? editNoteKey(route.id)
          : `${route.name}:${'id' in route ? route.id : ''}`
  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [pageKey])

  return (
    <AssetLoaderContext.Provider value={loadAsset}>
    <AutoBackupRunner />
    <SyncRunner />
    <AppShell route={route} notices={<StorageNotices />}>
      {ready ? (
        <Suspense
          fallback={
            <p className="mx-auto max-w-5xl px-4 py-16 text-muted sm:px-6" role="status">
              Đang mở trang…
            </p>
          }
        >
          <Page route={route} newNoteKey={newNoteKey} />
        </Suspense>
      ) : (
        <p className="mx-auto max-w-5xl px-4 py-16 text-muted sm:px-6" role="status">
          Đang mở dữ liệu…
        </p>
      )}
    </AppShell>
    <UpdatePrompt />
    </AssetLoaderContext.Provider>
  )
}

export default function App() {
  return (
    <AppDataProvider>
      <ToastProvider>
        <DialogProvider>
          <Shell />
        </DialogProvider>
      </ToastProvider>
    </AppDataProvider>
  )
}
