import './styles/global.css'
import { createApp } from 'vue'
import App from './App.vue'
import { initDemoMode } from './demo/demoMode.js'

// 데모 전용 빌드(VUE_APP_DEMO_MODE=true)일 때만 동작합니다. 일반 빌드에서는 아무 일도 하지 않습니다.
initDemoMode()

createApp(App).mount('#app')
