const { defineConfig } = require('@vue/cli-service')
module.exports = defineConfig({
  transpileDependencies: true,
  // 배포 경로 (기본 '/'). 하위 경로에 배포할 때만 VUE_APP_PUBLIC_PATH로 지정합니다. 예: '/ai-career-coach/'
  publicPath: process.env.VUE_APP_PUBLIC_PATH || '/'
})
