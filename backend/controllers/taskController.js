

// Create task
export const createTask = async (req, res) => {
    try {
        const {userId} = req.auth();
        const {projectId, title, description, type, status, priority, assigneeId, due_date} = req.body

        const origin = req.get('origin')

        // Check if user has admin role for project
        const project = await prisma.project.findUnique({
            where: {id: projectId},
            include: {members: {include: {user: true}}}
        })

        if(!project) {
            return res.status(404).json({message: "Project not found"})
        } else if(project.team_lead !== userId) {
            return res.status(403).json({message: "You are not admin here to make changes"})
        } else if(assigneeId && !project.members.find((member) => member.user.id === assigneeId)) {
            return res.status(403).json({message: "Assignee is not a member of the workspace/project"})
        }

        const task = await prisma.task.create({
            data: {
                projectId,
                title,
                description,
                priority,
                assigneeId,
                status,
                due_date: new Date(due_date)
            }
        })

        const taskWithAssignee = await prisma.task.findUnique({
            where: {id: task.id},
            include: {assignee: true}
        })

        res.json({task: taskWithAssignee, message: "Task Created Successfully"})
    } catch (error) {
        console.log(error);
        res.status(500).json({message: error.code || error.message})
    }
}

// Update task
export const updateTask = async (req, res) => {
    try {

        const task = await prisma.task.findUnique({
            where: {id: req.params.id}
        })

        if(!task) {
            return res.status(404).json({message: "Task not found"})
        }
        const {userId} = req.auth();
        

        // Check if user has admin role for project
        const project = await prisma.project.findUnique({
            where: {id: projectId},
            include: {members: {include: {user: true}}}
        })

        if(!project) {
            return res.status(404).json({message: "Project not found"})
        } else if(project.team_lead !== userId) {
            return res.status(403).json({message: "You are not admin here to make changes"})
        } else if(assigneeId && !project.members.find((member) => member.user.id === assigneeId)) {
            return res.status(403).json({message: "Assignee is not a member of the workspace/project"})
        }

        const task = await prisma.task.create({
            data: {
                projectId,
                title,
                description,
                priority,
                assigneeId,
                status,
                due_date: new Date(due_date)
            }
        })

        const taskWithAssignee = await prisma.task.findUnique({
            where: {id: task.id},
            include: {assignee: true}
        })

        res.json({task: taskWithAssignee, message: "Task Created Successfully"})
    } catch (error) {
        console.log(error);
        res.status(500).json({message: error.code || error.message})
    }
}