import { clerkClient } from "@clerk/express"
import { prisma } from "../configs/prisma.js"

const workspaceRole = (role) => role === "org:admin" ? "ADMIN" : "MEMBER"

// Clerk creates the organization immediately. Inngest only copies it into
// Postgres after a webhook, so the dashboard would stay on the create screen
// until that event arrives. Copy the user's Clerk organizations on read.
const syncClerkOrganizations = async (userId) => {
    const [clerkUser, memberships] = await Promise.all([
        clerkClient.users.getUser(userId),
        clerkClient.users.getOrganizationMembershipList({ userId, limit: 100 }),
    ])

    await prisma.user.upsert({
        where: { id: userId },
        update: {},
        create: {
            id: userId,
            email: clerkUser.emailAddresses[0]?.emailAddress,
            name: [clerkUser.firstName, clerkUser.lastName].filter(Boolean).join(" "),
            image: clerkUser.imageUrl || "",
        },
    })

    for (const membership of memberships.data) {
        const org = membership.organization
        const ownerId = org.createdBy || userId

        if (ownerId !== userId) {
            const owner = await clerkClient.users.getUser(ownerId)
            await prisma.user.upsert({
                where: { id: ownerId },
                update: {},
                create: {
                    id: ownerId,
                    email: owner.emailAddresses[0]?.emailAddress,
                    name: [owner.firstName, owner.lastName].filter(Boolean).join(" "),
                    image: owner.imageUrl || "",
                },
            })
        }

        await prisma.workspace.upsert({
            where: { id: org.id },
            update: {
                name: org.name,
                slug: org.slug,
                image_url: org.imageUrl || "",
            },
            create: {
                id: org.id,
                name: org.name,
                slug: org.slug,
                ownerId,
                image_url: org.imageUrl || "",
            },
        })

        await prisma.workspaceMember.upsert({
            where: { userId_workspaceId: { userId, workspaceId: org.id } },
            update: { role: workspaceRole(membership.role) },
            create: {
                userId,
                workspaceId: org.id,
                role: workspaceRole(membership.role),
            },
        })
    }
}

// get all workspace for a user
export const getUserWorkspaces = async (req, res) => {
    try {
        const {userId} = await req.auth()
        await syncClerkOrganizations(userId)
        const workspaces = await prisma.workspace.findMany({
            where: {
                members: {
                    some: {userId: userId}
                }
            }, include: {
                members: {include: {user: true}},
                projects: {include: {tasks: {include: {assignee: true, comments: {include: {user: true}}}},
                members: {include: {user: true}}
                }},
                owner: true
            }
        })

        res.json({workspaces})
    } catch (error) {   
        console.log(error)
        res.status(500).json({message: error.message || error.code || "Internal server error"})
    }
}

// add member to workspace
export const addMember = async (req ,res) => {
    try {
        const {userId} = await req.auth()
        const {email, role, workspaceId, message} = req.body;

        //check if user exist
        const user = await prisma.user.findUnique({where: {email}});

        if(!user) {
            return res.status(404).json({message: "User not found"});
        }
        if(!role || !workspaceId) {
            return res.status(400).json({message: "Missing required fields"});
        }
        if(!["ADMIN", "MEMBER"].includes(role)) {
            return res.status(400).json({message: "Invalid role"});
        }

        //fetch workspace
        const workspace = await prisma.workspace.findUnique({
            where: {id: workspaceId},
            include: {members: true}
        })

        if(!workspace) {
            return res.status(404).json({message: "Workspace not found"});
        }
        
        // check creator has the admin role
        if(!workspace.members.find((member) => member.userId === userId && member.role === "ADMIN")) {
            return res.status(403).json({message: "You are not authorized to add members to this workspace"});
        }

        // check is user is already a member
        const existingMember = workspace.members.find((member) => member.userId === userId);

        if(existingMember) {
            return res.status(400).json({message: 'User already exists'});
        }

        const member = await prisma.workspaceMember.create({
            data: {
                userId: user.id,
                workspaceId,
                role,
                message
            }
        })

        res.status(201).json({member, message: "Member added successfully"})
    } catch (error) {
        console.log(error)
        res.status(500).json({message: error.message || error.code || "Internal server error"})
    }
}