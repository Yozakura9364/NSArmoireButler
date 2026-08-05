import { createRouter, createWebHashHistory } from 'vue-router'
import NSArmoirePage from '@/pages/armoire/NSArmoirePage.vue'

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    {
      path: '/',
      alias: '/ffxiv/armoire',
      name: 'armoire',
      component: NSArmoirePage
    },
    {
      path: '/:pathMatch(.*)*',
      redirect: '/'
    }
  ]
})

router.afterEach(() => {
  document.title = 'NSArmoire Butler'
})

export default router
