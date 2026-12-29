import { useState, useEffect } from 'react'
import Navbar from '../components/Navbar'
import Sidebar from '../components/Sidebar'
import { Outlet } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { loadTheme } from '../features/themeSlice'
import { Loader2Icon } from 'lucide-react'
import {useUser, useAuth, useOrganizationList, SignIn, CreateOrganization} from '@clerk/react'
import {fetchWorkspaces} from '../features/workspaceSlice'

const Layout = () => {
    const [isSidebarOpen, setIsSidebarOpen] = useState(false)
    const [workspacesReadyFor, setWorkspacesReadyFor] = useState(null)
    const { loading, workspaces } = useSelector((state) => state.workspace)
    const dispatch = useDispatch()
    const {user, isLoaded} = useUser()
    const {getToken} = useAuth()
    const { userMemberships } = useOrganizationList({ userMemberships: true })
    const organizationCount = userMemberships?.data?.length ?? 0

    // Initial load of theme
    useEffect(() => {
        dispatch(loadTheme())
    }, [dispatch])

    // Fetch once per signed-in user. Clerk updates the user object while
    // Create Organization is submitting, and refetching here unmounts that form.
    useEffect(() => {
        if (!isLoaded || !user?.id) return
        let cancelled = false
        dispatch(fetchWorkspaces({ getToken })).finally(() => {
            if (!cancelled) setWorkspacesReadyFor(user.id)
        })
        return () => {
            cancelled = true
        }
    }, [isLoaded, user?.id, dispatch])

    // After Clerk creates an organization, load it into the app. The form stays
    // mounted while this request runs because the workspace list is still empty.
    useEffect(() => {
        if (!isLoaded || !user?.id || workspacesReadyFor !== user.id) return
        if (organizationCount === 0 || workspaces.length >= organizationCount) return
        dispatch(fetchWorkspaces({ getToken }))
    }, [organizationCount, workspaces.length, workspacesReadyFor, isLoaded, user?.id, dispatch])
    
    if(!user) {
        return (
            <div className='flex items-center justify-center h-screen bg-white dark:bg-zinc-950'>
                <SignIn/>
            </div>
        )
    }

    if (workspacesReadyFor !== user.id || (loading && workspaces.length > 0)) return (
        <div className='flex items-center justify-center h-screen bg-white dark:bg-zinc-950'>
            <Loader2Icon className="size-7 text-blue-500 animate-spin" />
        </div>
    )

    if(user && workspaces.length === 0) {
        return (
            <div className='min-h-screen flex items-center justify-center bg-white dark:bg-zinc-950'>
                <CreateOrganization afterCreateOrganizationUrl="/" skipInvitationScreen />
            </div>
        )
    }

    return (
        <div className="flex bg-white dark:bg-zinc-950 text-gray-900 dark:text-slate-100">
            <Sidebar isSidebarOpen={isSidebarOpen} setIsSidebarOpen={setIsSidebarOpen} />
            <div className="flex-1 flex flex-col h-screen">
                <Navbar isSidebarOpen={isSidebarOpen} setIsSidebarOpen={setIsSidebarOpen} />
                <div className="flex-1 h-full p-6 xl:p-10 xl:px-16 overflow-y-scroll">
                    <Outlet />
                </div>
            </div>
        </div>
    )
}

export default Layout
