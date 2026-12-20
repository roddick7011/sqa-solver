// 全域 Profile Context
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import type { Profile } from '../types'
import { getCurrentProfileId, setCurrentProfileId } from '../utils/profile'

interface ProfileContextValue {
  profiles: Profile[]                          // 所有 profile（含 archived）
  activeProfiles: Profile[]                    // 未封存的
  current: Profile | null                      // 目前選中的 profile
  currentId: string | null                     // 目前選中的 profile id
  setCurrentId: (id: string) => void           // 切換
  ready: boolean                               // 是否已完成首次 profile 設定
  profilesLoaded: boolean                      // IndexedDB 的 profiles 查詢是否已回來
}

const ProfileContext = createContext<ProfileContextValue | null>(null)

export function ProfileProvider({ children }: { children: ReactNode }) {
  // 重要：要傳 defaultResult = null，才能區分「查詢還沒回來（undefined）」與
  // 「已經確認查詢結果是空的（[]）」。否則第一次 render 時 allProfiles 會暫時是 []，
  // ready 立刻變 false，Layout 的 ProfileSetupModal 就會閃一下「建立第一個帳號」。
  const allProfilesResult = useLiveQuery(() => db.profiles.toArray(), [], null)
  const profilesLoaded = allProfilesResult !== null
  const allProfiles = allProfilesResult ?? []
  const [currentId, _setCurrentId] = useState<string | null>(() => getCurrentProfileId())

  // 同步 localStorage 寫入
  const setCurrentId = useCallback((id: string) => {
    _setCurrentId(id)
    setCurrentProfileId(id)
  }, [])

  // 如果 currentId 指向不存在的 profile（被刪除/封存），自動 fallback 到第一個 active
  // 注意：要等 IndexedDB 查詢完成（profilesLoaded）才做，否則初始 [] 不會有影響；
  //        若點「刪除目前 profile」，在 allProfiles 還沒更新前就 fallback，避免短暫 current=null。
  useEffect(() => {
    if (!profilesLoaded) return
    if (allProfiles.length === 0) return
    if (currentId && allProfiles.some(p => p.id === currentId && !p.archived)) return
    const firstActive = allProfiles.find(p => !p.archived)
    if (firstActive) setCurrentId(firstActive.id)
  }, [profilesLoaded, allProfiles, currentId, setCurrentId])

  const activeProfiles = useMemo(() => allProfiles.filter(p => !p.archived), [allProfiles])
  const current = useMemo(
    () => allProfiles.find(p => p.id === currentId && !p.archived) ?? null,
    [allProfiles, currentId],
  )

  const ready = profilesLoaded && activeProfiles.length > 0 && current !== null

  return (
    <ProfileContext.Provider value={{ profiles: allProfiles, activeProfiles, current, currentId, setCurrentId, ready, profilesLoaded }}>
      {children}
    </ProfileContext.Provider>
  )
}

export function useProfile() {
  const ctx = useContext(ProfileContext)
  if (!ctx) throw new Error('useProfile must be used within ProfileProvider')
  return ctx
}