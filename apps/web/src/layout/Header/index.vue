<template>
  <header class="flex items-center h-20 border-b border-gray-200 dark:border-slate-700 justify-center sticky top-0 bg-white dark:bg-slate-900 z-10">
    <div class="w-[1200px] mx-auto flex items-center justify-between">
      <div
        class="text-2xl font-bold bg-indigo-700 text-white rounded-[10px] px-2 py-1 w-10 flex items-center justify-center h-10">
        E
      </div>
      <div class="text-2xl font-bold">English App</div>
      <template v-for="route in routes" :key="route.path">
        <div
          @click="gotoPath(route.path)"
          :class="isActive(route.path)"
          class="flex items-center gap-2 cursor-pointer rounded-[10px] px-2 py-1">
          <el-icon>
            <component :is="route.icon" />
          </el-icon>
          <span>{{ route.name }}</span>
        </div>
      </template>
      <div class="flex items-center gap-2 bg-blue-200 dark:bg-blue-950 text-blue-700 dark:text-blue-300 rounded-full px-2 py-1">
        <el-icon>
          <Sunny />
        </el-icon>
        <span class="font-bold text-sm">{{ userStore.getUser?.wordNumber ?? 0 }}</span>
      </div>
      <div class="flex items-center gap-2 bg-amber-200 dark:bg-amber-950 text-amber-700 dark:text-amber-300 rounded-full px-2 py-1">
        <el-icon>
          <Star />
        </el-icon>
        <span class="font-bold text-sm">{{ userStore.getUser?.dayNumber ?? 0 }}</span>
      </div>
      <button
        type="button"
        role="switch"
        aria-label="深色模式"
        :aria-checked="isDarkTheme"
        :title="isDarkTheme ? '切换为浅色模式' : '切换为深色模式'"
        class="relative inline-flex h-8 shrink-0 cursor-pointer items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
        @click="toggleTheme">
        <span
          class="flex h-6 w-11 items-center rounded-full border border-slate-300 bg-slate-200 px-0.5 dark:border-indigo-800 dark:bg-indigo-950"
          aria-hidden="true">
          <span
            class="grid size-4.5 place-items-center rounded-full bg-white text-amber-700 shadow-sm motion-safe:transition-transform dark:translate-x-5 dark:bg-indigo-800 dark:text-indigo-100">
            <Sunny v-if="!isDarkTheme" class="size-3" />
            <Moon v-else class="size-3" />
          </span>
        </span>
      </button>
      <el-popover :width="340">
        <template #reference>
          <div class="flex items-center gap-2 border-l cursor-pointer border-gray-200 dark:border-slate-700 pl-4">
            <img class="w-10 h-10 rounded-full ml-2 mr-2" :src="avatar" />
            <span class="text-sm font-bold">{{ userStore.getUser?.name ?? '游客' }}</span>
          </div>
        </template>
        <Profile />
      </el-popover>
    </div>
  </header>
</template>

<script setup lang="ts">
import { Sunny, Moon, Star, HomeFilled, Notebook, MagicStick, Reading, Setting } from '@element-plus/icons-vue';
import { useRouter } from 'vue-router';
import { watch, ref } from 'vue';
import { useUserStore } from '@/stores/user';
import Profile from '../Profile/index.vue';
import { useAvatar } from '@/hooks/useAvatar';
import { useLogin } from '@/hooks/useLogin';
import { isDarkTheme, transitionTheme } from '@/theme';

function toggleTheme(event: MouseEvent) {
  if (event.currentTarget instanceof HTMLButtonElement) {
    return transitionTheme(isDarkTheme.value ? 'light' : 'dark', event.currentTarget);
  }
}
const { avatar } = useAvatar();
const { login } = useLogin();
const userStore = useUserStore();
const router = useRouter();
const currentPath = ref('');
const routes = [
  { path: '/', name: '主页', icon: HomeFilled, isAuth: false }, //不需要登录
  { path: '/chat/index', name: 'AI', icon: MagicStick, isAuth: true }, //需要登录
  { path: '/word-book/index', name: '词库', icon: Notebook, isAuth: false }, //不需要登录
  { path: '/courses/index', name: '课程', icon: Reading, isAuth: false }, //不需要登录
  { path: '/setting/index', name: '设置', icon: Setting, isAuth: true }, //需要登录
];
const isActive = (path: string) => {
  return currentPath.value === path
    ? 'bg-blue-200 dark:bg-blue-950 text-blue-700 dark:text-blue-300'
    : 'text-gray-500 dark:text-slate-400 hover:bg-blue-200 dark:hover:bg-blue-950 hover:text-blue-700 dark:hover:text-blue-300';
};
watch(
  () => router.currentRoute.value,
  newVal => {
    currentPath.value = newVal.path;
  },
  {
    immediate: true,
  },
);
const gotoPath = async (path: string) => {
  const isAuth = routes.find(route => route.path === path)?.isAuth ?? false;
  //如果是true表示必须登录
  if (isAuth) {
    await login();
    //如果登录了下面的代码才会走
    if (userStore.getUser) {
      router.push(path);
    }
  } else {
    router.push(path);
  }
};
</script>
