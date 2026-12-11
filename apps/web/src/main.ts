import { createApp } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import router from './router';
import ElementPlus from 'element-plus';
import 'element-plus/dist/index.css';
import 'element-plus/theme-chalk/dark/css-vars.css';
import '@/assets/base.css';
import './theme';
import piniaPluginPersistedstate from 'pinia-plugin-persistedstate';
import zhCn from 'element-plus/es/locale/lang/zh-cn';
import focusPlugin from './directives/focus';

const app = createApp(App);
const pinia = createPinia();
pinia.use(piniaPluginPersistedstate);
app.use(pinia);
app.use(ElementPlus, {
  locale: zhCn,
});
app.use(router);
app.use(focusPlugin);

app.mount('#app');
