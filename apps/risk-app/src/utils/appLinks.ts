const env = (import.meta as any)?.env || {}
const browserOrigin = () => (typeof window === 'undefined' ? '' : window.location.origin)

const envOrigin = (keys: string[]) => {
  for (const key of keys) {
    const value = env[key]
    if (typeof value === 'string' && value.trim()) return value.trim().replace(/\/+$/, '')
  }
  return ''
}

/**
 * risk-app 外链 Origin：
 * 1) 显式配置优先（VITE_RISK_APP_URL / 根 .env 的 VITE_RISK_EXTERNAL_URL）；
 * 2) 独立运行与 qiankun 宿主都用当前 window.location.origin，避免写死 localhost；
 * 3) SSR/预渲染阶段返回空串，由调用方决定是否降级为相对路径。
 */
export const getRiskAppOrigin = () => envOrigin(['VITE_RISK_APP_URL', 'VITE_RISK_EXTERNAL_URL']) || browserOrigin()

export const buildRiskAppUrl = (path: string) => {
  const origin = getRiskAppOrigin()
  const normalizedPath = path.startsWith('/') ? path : `/${path}`
  return `${origin}${normalizedPath}`
}

/**
 * data-community-app 外链 Origin：生产/Shell 与宿主同域，开发态走独立端口 5185。
 */
export const getDataCommunityOrigin = () => {
  const configured = envOrigin(['VITE_DCA_APP_URL', 'VITE_DATA_COMMUNITY_URL'])
  if (configured) return configured
  if (env.DEV) return 'http://127.0.0.1:5185'
  return browserOrigin()
}

export const buildDataCommunityUrl = (path: string) => {
  const origin = getDataCommunityOrigin()
  const normalizedPath = path.startsWith('/') ? path : `/${path}`
  return `${origin}${normalizedPath}`
}

