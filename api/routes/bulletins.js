const express = require('express');
const { insightsDb } = require('../database');
const { createLogger } = require('../logger');
const log = createLogger('api/bulletins');

const router = express.Router();

/**
 * @swagger
 * /api/v1/bulletins/id:
 *   get:
 *     tags:
 *       - Bulletins
 *     summary: Get a bulletin by ID
 *     description: Returns one bulletin by its ID.
 *     parameters:
 *       - in: query
 *         name: id
 *         required: true
 *         schema:
 *           type: number
 *         description: The bulletin ID.
 *     responses:
 *       200:
 *         description: Bulletin retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 id:
 *                   type: string
 *                 title:
 *                   type: string
 *                 slug:
 *                   type: string
 *                 excerpt:
 *                   type: string
 *                 content:
 *                   type: string
 *                 model:
 *                   type: string
 *                 upvotes:
 *                   type: number
 *                 downvotes:
 *                   type: number
 *                 sources:
 *                   type: string
 *                 trending:
 *                   type: number
 *                 created_at:
 *                   type: number
 *                 updated_at:
 *                   type: number
 *       400:
 *         $ref: '#/components/schemas/Error'
 *       500:
 *         $ref: '#/components/schemas/Error'
 */
router.get('/id', async (req, res) => {
  try {
    const { id } = req.query;

    const bulletin = insightsDb.getBulletinByID(id);

    return res.status(200).json({
      ...bulletin
    });
  } catch (error) {
    log.error('Error listing bulletins:', { error: error });
    res.status(500).json({ error: 'Failed to list bulletins' });
  }
});

/**
 * @swagger
 * /api/v1/bulletins/list:
 *   get:
 *     tags:
 *       - Bulletins
 *     summary: List all bulletins
 *     description: Returns all bulletins from the database with their details.
 *     parameters:
 *       - in: query
 *         name: page
 *         required: false
 *         schema:
 *           type: number
 *         description: The pagination page number.
 *       - in: query
 *         name: sort
 *         required: false
 *         schema:
 *           type: string
 *         description: The type of sorting to use.
 *     responses:
 *       200:
 *         description: Bulletins retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 page: 
 *                   type: number
 *                 total: 
 *                   type: number
 *                 pages:
 *                   type: number
 *                 bulletins:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       id:
 *                         type: string
 *                       title:
 *                         type: string
 *                       slug:
 *                         type: string
 *                       excerpt:
 *                         type: string
 *                       content:
 *                         type: string
 *                       model:
 *                         type: string
 *                       upvotes:
 *                         type: number
 *                       downvotes:
 *                         type: number
 *                       sources:
 *                         type: string
 *                       trending:
 *                         type: number
 *                       created_at:
 *                         type: number
 *                       updated_at:
 *                         type: number
 *                       score:
 *                         type: number
 *                       tags:
 *                         type: string
 *                 sort:
 *                   type: string
 *       400:
 *         $ref: '#/components/schemas/Error'
 *       500:
 *         $ref: '#/components/schemas/Error'
 */
router.get('/list', async (req, res) => {
  try {
    const { page, sort } = req.query;
    let displayPage = !page ? 1 : parseInt(page);
    const maxPerPage = 10;
    const offsetPage = (displayPage-1) * maxPerPage;
    const sortBy = ['hot', 'new', 'top'].includes(sort) ? sort : 'hot';

    const bulletins = insightsDb.getAllBulletins(sortBy, maxPerPage, offsetPage);
    const cntBulletins = insightsDb.getBulletinsCount();

    return res.status(200).json({
      bulletins: bulletins,
      page: displayPage,
      total: cntBulletins,
      pages: parseInt(cntBulletins/maxPerPage)+1,
      sort: sortBy,
    });
  } catch (error) {
    log.error('Error listing bulletins:', { error: error });
    res.status(500).json({ error: 'Failed to list bulletins' });
  }
});

/**
 * @swagger
 * /api/v1/bulletins/vote:
 *   post:
 *     tags:
 *       - Bulletins
 *     summary: Register upvote/downvote for a bulletin.
 *     description: Registers a vote for a bulletin.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - bulletinID
 *               - userID
 *               - voteValue
 *             properties:
 *               bulletinID:
 *                 type: string
 *               userID:
 *                 type: string
 *               voteValue:
 *                 type: number
 *     responses:
 *       200:
 *         description: Vote registered successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 score:
 *                   type: number
 *       400:
 *         $ref: '#/components/schemas/Error'
 *       500:
 *         $ref: '#/components/schemas/Error'
 */
router.post('/vote', async (req, res) => {
  try {
    const { bulletinID, userID, voteValue } = req.body;
    if (!bulletinID || !userID || (voteValue !== 1 && voteValue !== -1)) {
      return res.status(400).json({ error: 'Invalid Request' });
    }

    const bulletin = insightsDb.registerVote({
      bulletinID, userID, voteValue
    });

    log.info('Vote registered successfully', {bulletinID, userID, voteValue});

    // NOTE: the score is computed by substracting the number of downvotes from
    // the number of upvotes, this notably implies that a *vote change* always
    // adds or removes 2 from the actual score, e.g.: before `-1` vote comes in
    // the bulletin has 3 upvotes and 0 downvotes, thus `3 - 0 = 3` ; when the
    // vote is counted, there will be 2 upvotes and 1 downvote, i.e. `2 - 1 = 1`.
    score = bulletin.upvotes - bulletin.downvotes;
    return res.status(200).json({
      success: true,
      score: score,
    });
  } catch (error) {
    log.error('Error registering vote:', { error: error });
    res.status(500).json({ error: 'Failed to register vote' });
  }
});

/**
 * @swagger
 * /api/v1/bulletins/tags:
 *   get:
 *     tags:
 *       - Bulletins
 *     summary: List all bulletin tags
 *     description: Returns all bulletin tags from the database.
 *     parameters:
 *       - in: query
 *         name: page
 *         required: false
 *         schema:
 *           type: number
 *         description: The pagination page number.
 *     responses:
 *       200:
 *         description: Bulletin Tags retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 page: 
 *                   type: number
 *                 total: 
 *                   type: number
 *                 tags:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       id:
 *                         type: string
 *                       name:
 *                         type: string
 *       400:
 *         $ref: '#/components/schemas/Error'
 *       500:
 *         $ref: '#/components/schemas/Error'
 */
router.get('/tags', async (req, res) => {
  try {
    const { page, sort } = req.query;
    let displayPage = !page ? 1 : parseInt(page);
    const maxPerPage = 50;
    const offsetPage = (displayPage-1) * maxPerPage;

    const tags = insightsDb.getAllBulletinTags(maxPerPage, offsetPage);
    const cntTags = insightsDb.getBulletinTagsCount();

    return res.status(200).json({
      tags: tags,
      page: displayPage,
      total: cntTags,
    });
  } catch (error) {
    log.error('Error listing bulletins:', { error: error });
    res.status(500).json({ error: 'Failed to list bulletins' });
  }
});

module.exports = router;
