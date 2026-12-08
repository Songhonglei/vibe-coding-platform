import useSWR from 'swr'

interface Model {
  id: string
  label: string
}

const EMPTY_MODELS: Model[] = []

export function useAvailableModels() {
  const { data, isLoading, error } = useSWR<Model[]>('/api/models', async (path: string) => {
    const response = await fetch(path)
    if (!response.ok) throw new Error('无法加载模型列表。')
    const data: { models: { id: string; name: string }[] } = await response.json()
    return data.models.map(({ id, name }) => ({ id, label: name }))
  }, { errorRetryCount: 3 })

  return { models: data ?? EMPTY_MODELS, isLoading, error }
}
