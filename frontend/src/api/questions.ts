import apiClient from './client'

export type KbQuestionDifficulty = 'EASY' | 'MEDIUM' | 'HARD'

export interface KbQuestionView {
  id: number
  kbId: number
  documentId: number
  chunkId: number | null
  stem: string
  answer: string | null
  difficulty: KbQuestionDifficulty | null
  company: string | null
  role: string | null
  year: number | null
  tags: string[]
  createdAt: string
}

export interface KbQuestionPageView {
  items: KbQuestionView[]
  total: number
}

export interface KbQuestionQuery {
  keyword?: string
  difficulty?: string
  company?: string
  limit?: number
  offset?: number
}

export interface KbQuestionReferenceView {
  chunkId: number
  kbId: number
  documentId: number
  documentName: string | null
  heading: string | null
  text: string
  concepts: string[]
}

/**
 * 题库浏览。
 *
 * 筛选一律下推到后端：题库上千题时，前端只拿一页再本地过滤，等于"搜不到"。
 */
export const questionApi = {
  list: (kbId: number, query: KbQuestionQuery = {}) => {
    const params = new URLSearchParams()
    params.set('limit', String(query.limit ?? 50))
    params.set('offset', String(query.offset ?? 0))
    if (query.keyword) params.set('keyword', query.keyword)
    if (query.difficulty) params.set('difficulty', query.difficulty)
    if (query.company) params.set('company', query.company)
    return apiClient.get<KbQuestionPageView, KbQuestionPageView>(
      `/v1/kb/${kbId}/questions?${params.toString()}`
    )
  },
  companies: (kbId: number) =>
    apiClient.get<string[], string[]>(`/v1/kb/${kbId}/questions/companies`),
  detail: (id: number) => apiClient.get<KbQuestionView, KbQuestionView>(`/v1/kb/questions/${id}`),
  references: (id: number) =>
    apiClient.get<KbQuestionReferenceView[], KbQuestionReferenceView[]>(
      `/v1/kb/questions/${id}/references`
    )
}
