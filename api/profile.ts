// api/profile.ts
import { VercelRequest, VercelResponse } from '@vercel/node';
import { getDb } from './_utils/mongodb.js';
import { verifyToken, DecodedToken } from './_utils/auth.js';
import { getInitialUserData } from './_shared/data.js';
import { UserProfile, Phrase } from '../../types.js';
import { ObjectId } from 'mongodb';

async function handler(req: VercelRequest, res: VercelResponse) {
    try {
        const decodedToken = await verifyToken(req.headers.authorization);
        const userId = decodedToken.sub;

        if (req.method === 'GET') {
            return await handleGet(res, userId, decodedToken);
        }
        if (req.method === 'POST') {
            return await handlePost(req, res, userId);
        }
        if (req.method === 'PUT') {
            return await handlePut(req, res, userId);
        }
        
        res.setHeader('Allow', ['GET', 'POST', 'PUT']);
        return res.status(405).end(`Method ${req.method} Not Allowed`);
    } catch (error) {
        console.error('Profile API error:', error);
        if (error instanceof Error && (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError')) {
            return res.status(401).json({ message: 'Unauthorized' });
        }
        const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred';
        return res.status(500).json({ message: 'Internal Server Error', error: errorMessage });
    }
}

async function handleGet(res: VercelResponse, userId: string, decodedToken: DecodedToken) {
    const db = await getDb();
    const users = db.collection('users');
    let user = await users.findOne({ _id: userId });

    if (!user) {
        // First-time login, create a profile
        const initialData = getInitialUserData();
        const newUser = {
            _id: userId,
            // Use email as initial username, user can change it later.
            // Auth0 guarantees email is present for new signups.
            username: decodedToken.email || `user_${userId.substring(0, 8)}`,
            role: 'user',
            isVerified: false,
            data: initialData,
            createdAt: new Date(),
        };
        await users.insertOne(newUser);
        user = newUser;
    }

    // Map DB schema to UserProfile type for the frontend
    const userProfile: UserProfile = {
        id: user._id,
        email: user.username, // 'email' field in frontend UserProfile is username
        role: user.role,
        isVerified: user.isVerified,
        data: user.data,
    };

    return res.status(200).json(userProfile);
}

async function handlePost(req: VercelRequest, res: VercelResponse, userId: string) {
    const { data } = req.body;
    if (!data) {
        return res.status(400).json({ message: 'No data provided to update.' });
    }

    const db = await getDb();
    const users = db.collection('users');
    const catalog = db.collection('cat_images');
    const publicPhrases = db.collection('public_phrases');

    // Build the update operation dynamically based on what's in 'data'
    const updateOps: { [key: string]: any } = {};
    for (const key in data) {
        updateOps[`data.${key}`] = data[key];
    }
    
    // Special handling for phrases to update public phrases
    if (data.phrases) {
        const user = await users.findOne({ _id: userId });
        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }
        
        const newPhrases: Phrase[] = data.phrases;
        
        for (const phrase of newPhrases) {
            if (phrase.isPublic) {
                const image = await catalog.findOne({ id: phrase.selectedImageId });
                if (image) {
                     const publicPhraseDoc = {
                        userId: userId,
                        phraseId: phrase.id,
                        username: user.username,
                        isUserVerified: user.isVerified,
                        text: phrase.text,
                        imageUrl: image.url,
                        imageTheme: image.theme,
                        likes: [],
                        createdAt: new Date(),
                    };

                    // Atomically find and update/insert
                    await publicPhrases.updateOne(
                        { userId: userId, phraseId: phrase.id },
                        { $set: publicPhraseDoc },
                        { upsert: true }
                    );
                }
            } else {
                // If a phrase is no longer public, remove it from the public collection
                await publicPhrases.deleteOne({ userId: userId, phraseId: phrase.id });
            }
        }
    }
    

    if (Object.keys(updateOps).length > 0) {
        await users.updateOne({ _id: userId }, { $set: updateOps });
    }

    return res.status(204).send(null);
}

async function handlePut(req: VercelRequest, res: VercelResponse, userId: string) {
    const { username, bio } = req.body;
    if (!username || typeof bio === 'undefined') {
        return res.status(400).json({ message: 'Username and bio are required.' });
    }
    
    if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) {
        return res.status(400).json({ message: 'Invalid username format.'});
    }

    if (bio.length > 150) {
        return res.status(400).json({ message: 'Bio is too long.'});
    }

    const db = await getDb();
    const users = db.collection('users');

    // Check if username is already taken by another user
    const existingUser = await users.findOne({ username: username, _id: { $ne: userId } });
    if (existingUser) {
        return res.status(409).json({ message: 'Username is already taken.' });
    }
    
    await users.updateOne(
        { _id: userId },
        { $set: { username: username, 'data.bio': bio } }
    );
    
    // Also update username in any public phrases they have
    await db.collection('public_phrases').updateMany(
        { userId: userId },
        { $set: { username: username } }
    );

    return res.status(204).send(null);
}

export default handler;
