/*
 * AI CAREER COACH
 * 첨삭본을 초안에 반영하기 직전의 원래 답변 보관 (되돌리기용)
 *
 * - 문항 id마다 보관본은 하나만 유지합니다.
 * - 정리 시점: 되돌리기 성공, 그 문항으로 AI 분석·첨삭 새로 시작, 초안 전체 삭제
 * - 초안과 같은 브라우저 저장소(localStorage)에만 저장하며 외부로 전송하지 않습니다.
 */
import { appLocalStorage } from './appStorage.js'

export const REVISION_BACKUP_STORAGE_KEY = 'ai_career_coach_resume_revision_backup_v1'

function readStore() {
  try {
    const saved = JSON.parse(appLocalStorage().getItem(REVISION_BACKUP_STORAGE_KEY) || 'null')
    if (saved?.version === 1 && saved.backups && typeof saved.backups === 'object') {
      return saved
    }
  } catch (error) {
    console.warn('되돌리기 보관본 읽기 실패:', error)
  }
  return { version: 1, backups: {} }
}

function writeStore(store) {
  if (Object.keys(store.backups).length === 0) {
    appLocalStorage().removeItem(REVISION_BACKUP_STORAGE_KEY)
  } else {
    appLocalStorage().setItem(REVISION_BACKUP_STORAGE_KEY, JSON.stringify(store))
  }
}

// 반영 직전의 원래 답변을 보관합니다. 성공하면 true를 돌려줍니다.
export function saveRevisionBackup(entryId, originalAnswer, revisedAnswer) {
  try {
    const store = readStore()
    store.backups[String(entryId)] = {
      originalAnswer,
      revisedAnswer,
      savedAt: new Date().toISOString()
    }
    writeStore(store)
    return true
  } catch (error) {
    console.error('되돌리기 보관본 저장 실패:', error)
    return false
  }
}

export function loadRevisionBackup(entryId) {
  const backup = readStore().backups[String(entryId)]
  return backup && typeof backup.originalAnswer === 'string' && typeof backup.revisedAnswer === 'string'
    ? backup
    : null
}

export function removeRevisionBackup(entryId) {
  try {
    const store = readStore()
    if (!(String(entryId) in store.backups)) return true
    delete store.backups[String(entryId)]
    writeStore(store)
    return true
  } catch (error) {
    console.warn('되돌리기 보관본 삭제 실패:', error)
    return false
  }
}

export function clearRevisionBackups() {
  try {
    appLocalStorage().removeItem(REVISION_BACKUP_STORAGE_KEY)
    return true
  } catch (error) {
    console.warn('되돌리기 보관본 전체 삭제 실패:', error)
    return false
  }
}
