// 部署剪裁开关
//
// 单机部署（4C/3.6G）不跑 ES + Milvus，知识库那条链路（文档入库 / 双库 RAG / 题库刷题）
// 不随包上线：侧栏入口与 /kb 路由一起收起。
//
// 写法刻意用字面量比较：Vite 在构建期把 import.meta.env.VITE_KB_ENABLED 替换成具体值，
// 于是这里的表达式会被折叠成常量，未启用的页面连同组件一起被摇掉（bundle 里不会留代码）。
//
// 要恢复时不用改代码，构建前给环境变量即可：
//   VITE_KB_ENABLED=true npm run build
export const KB_ENABLED =
  import.meta.env.VITE_KB_ENABLED === 'true' || import.meta.env.VITE_KB_ENABLED === '1'
