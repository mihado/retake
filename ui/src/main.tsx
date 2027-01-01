import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from '@tanstack/react-router'
import './index.css'
import { queryClient } from './data'
import { router } from './router'
import { TooltipProvider } from '@/components/ui/tooltip'
import { VersionWatch } from './components/VersionWatch'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <RouterProvider router={router} />
        <VersionWatch />
      </TooltipProvider>
    </QueryClientProvider>
  </StrictMode>,
)
