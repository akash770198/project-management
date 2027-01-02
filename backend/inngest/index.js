
import { Inngest } from "inngest";
import { prisma } from "../configs/prisma.js";
import sendEmail from "../configs/nodemailer.js"

// Create Inngest client
export const inngest = new Inngest({ id: "project-management" });

// Sync user creation
const syncUserCreation = inngest.createFunction(
    {
        id: "sync-user-from-clerk",
        triggers: [{ event: "clerk/user.created" }]
    },
    async ({ event }) => {
        const { data } = event;

        await prisma.user.create({
            data: {
                id: data.id,
                email: data?.email_addresses[0]?.email_address,
                name: data?.first_name + " " + data?.last_name,
                image: data?.image_url,
            }
        });
    }
);

// Sync user deletion
const syncUserDeletion = inngest.createFunction(
    {
        id: "delete-user-with-clerk",
        triggers: [{ event: "clerk/user.deleted" }]
    },
    async ({ event }) => {
        const { data } = event;

        await prisma.user.delete({
            where: {
                id: data.id,
            }
        });
    }
);

// Sync user updation
const syncUserUpdation = inngest.createFunction(
    {
        id: "update-user-from-clerk",
        triggers: [{ event: "clerk/user.updated" }]
    },
    async ({ event }) => {
        const { data } = event;

        await prisma.user.update({
            where: {
                id: data.id
            },
            data: {
                email: data?.email_addresses[0]?.email_address,
                name: data?.first_name + " " + data?.last_name,
                image: data?.image_url,
            }
        });
    }
);

// Inngest function to save Workspace data to db
const syncWorkspaceCreation = inngest.createFunction(
    {id: 'sync-workspace-from-clerk', 
    triggers: [{ event: "clerk/organization.created" }]},
    async ({event}) => {
        const {data} = event;
        await prisma.workspace.create({
            data: {
                id: data.id,
                name: data.name,
                slug: data.slug,
                ownerId: data.created_by,
                image_url: data.image_url
            }
        })
        //Add creator as Admin member
        await prisma.workspaceMember.create({
            data: {
                userId: data.created_by,
                workspaceId: data.id,
                role: 'ADMIN'
            }
        })
    }
)

// Inngest function to update the workspace data in db
const syncWorkspaceUpdation = inngest.createFunction(
    {id: 'update-workspace-from-clerk', 
    triggers: [{ event: "clerk/organization.updated" }]},
    async ({event}) => {
        const {data} = event;
        await prisma.workspace.update({
            where: {
                id: data.id
            },
            data: {
                name: data.name,
                slug: data.slug,
                image_url: data.image_url
            }
        })
    }
)

// Inngest function to delete the workspace from database
const syncWorkspaceDeletion = inngest.createFunction(
    {id: 'delete-workspace-with-clerk', 
    triggers: [{ event: "clerk/organization.deleted" }]},
    async ({event}) => {
        const {data} = event;
        await prisma.workspace.delete({
            where: {
                id: data.id
            }
        })
    }
)

// Inngest function to save workspace member data to db
const syncWorkspaceMemberCreation = inngest.createFunction(
    {id: 'sync-workspace-member-from-clerk', 
    triggers: [{ event: "clerk/organizationInvitation.accepted" }]},
    async ({event}) => {
        const {data} = event;
        await prisma.workspaceMember.create({
            data: {
                userId: data.user_id,
                workspaceId: data.organization_id,
                role: String(data.role_name).toUpperCase(),
            }
        })
    }
)

// Inngest function to send Email on Task Creation
const sendTaskAssignmentEmail = inngest.createFunction(
    {
        id: 'send-task-assignment-email',
        triggers: [{ event: "app/task.assigned" }]
    },
    async ({event, step}) => {
        const {taskId, origin} = event.data;

        const task = await prisma.task.findUnique({
            where: {id: taskId},
            include: {assignee: true, project: true}
        })

        await sendEmail({
            to: task.assignee.email,
            subject: `New Task Assigned: ${task.project.name}`,
            body: `Hi ${task.assignee.name},<br><br>You have been assigned a new task: <strong>${task.title}</strong> in project <strong>${task.project.name}</strong>.<br><br>Task Description: ${task.description}<br><br>Due Date: ${new Date(task.due_date).toDateString()}<br><br><a href="${origin}/tasks/${task.id}">View Task</a><br><br>Best regards,<br>Your Project Management Team`
        })

        if(new Date(task.due_date).toLocaleDateString() !== new Date().toLocaleDateString()) {
            await step.sleepUntil('wait-for-the-due-date', new Date(task.due_date))

            await step.run('check-if-task-is-completed', async () => {
                const task = await prisma.task.findUnique({
                    where: {id: taskId},
                    include: {assignee: true, project: true}
                })

                if(!task) {
                    return;
                }

                if(task.status !== 'DONE') {
                    await step.run('send-task-due-date-reminder-email', async () => {
                        await sendEmail({
                            to: task.assignee.email,
                            subject: `Task Due Date Reminder: ${task.project.name}`,
                            body: `Hi ${task.assignee.name},<br><br>This is a reminder that the task: <strong>${task.title}</strong> in project <strong>${task.project.name}</strong> is due today.<br><br>Task Description: ${task.description}<br><br>Due Date: ${new Date(task.due_date).toDateString()}<br><br><a href="${origin}/tasks/${task.id}">View Task</a><br><br>Best regards,<br>Your Project Management Team`
                        })
                    })
                }
            })
        }
    }
)


export const functions = [
    syncUserCreation,
    syncUserDeletion,
    syncUserUpdation,
    syncWorkspaceCreation,
    syncWorkspaceUpdation,
    syncWorkspaceDeletion,
    syncWorkspaceMemberCreation,
    sendTaskAssignmentEmail
];
