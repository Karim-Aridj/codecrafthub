/**
 * CodeCraftHub - A simple personalized learning platform API
 * ----------------------------------------------------------
 * This Express app lets developers track courses they want to learn.
 * Data is stored in a JSON file (courses.json) instead of a database.
 *
 * Run with: node app.js
 * Server URL: http://localhost:5000
 */

const express = require('express');
const fs = require('fs').promises;
const path = require('path');

const app = express();
const PORT = 5000;
const DATA_FILE = path.join(__dirname, 'courses.json');
const VALID_STATUSES = ['Not Started', 'In Progress', 'Completed'];

app.use(express.json());

app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.sendStatus(200);
  next();
});   

// ============================================================
// FILE HELPERS
// ============================================================

async function initializeDataFile() {
  try {
    await fs.access(DATA_FILE);
    console.log('📁 Found existing courses.json');
  } catch {
    await fs.writeFile(DATA_FILE, JSON.stringify([], null, 2));
    console.log('📁 Created new courses.json file');
  }
}

async function readCourses() {
  try {
    const data = await fs.readFile(DATA_FILE, 'utf8');
    if (!data.trim()) return [];
    return JSON.parse(data);
  } catch (error) {
    if (error.code === 'ENOENT') {
      await initializeDataFile();
      return [];
    }
    throw new Error(`Failed to read courses data: ${error.message}`);
  }
}

async function writeCourses(courses) {
  try {
    await fs.writeFile(DATA_FILE, JSON.stringify(courses, null, 2));
  } catch (error) {
    throw new Error(`Failed to save courses data: ${error.message}`);
  }
}

function generateNextId(courses) {
  if (courses.length === 0) return 1;
  return Math.max(...courses.map((c) => c.id)) + 1;
}

// ============================================================
// VALIDATION
// ============================================================

function isValidDate(dateString) {
  const regex = /^\d{4}-\d{2}-\d{2}$/;
  if (!regex.test(dateString)) return false;
  const date = new Date(`${dateString}T00:00:00Z`);
  if (isNaN(date.getTime())) return false;
  return date.toISOString().slice(0, 10) === dateString;
}

function validateCourse(data, isUpdate = false) {
  const errors = [];
  const requiredFields = ['name', 'description', 'target_date', 'status'];

  if (!isUpdate) {
    requiredFields.forEach((field) => {
      if (data[field] === undefined || data[field] === null || data[field] === '') {
        errors.push(`'${field}' is required`);
      }
    });
  }

  if (data.name !== undefined && (typeof data.name !== 'string' || !data.name.trim())) {
    errors.push("'name' must be a non-empty string");
  }

  if (data.description !== undefined && (typeof data.description !== 'string' || !data.description.trim())) {
    errors.push("'description' must be a non-empty string");
  }

  if (data.target_date !== undefined && data.target_date !== '' && !isValidDate(data.target_date)) {
    errors.push("'target_date' must be a valid date in YYYY-MM-DD format");
  }

  if (data.status !== undefined && data.status !== '' && !VALID_STATUSES.includes(data.status)) {
    errors.push(`'status' must be one of: ${VALID_STATUSES.join(', ')}`);
  }

  return errors;
}

function parseId(idParam) {
  const id = Number(idParam);
  return Number.isInteger(id) && id > 0 ? id : null;
}

// ============================================================
// ROUTES
// ============================================================

app.get('/', (req, res) => {
  res.json({
    message: 'Welcome to CodeCraftHub API 🚀',
    endpoints: {
      'POST /api/courses': 'Add a new course',
      'GET /api/courses': 'Get all courses',
      'GET /api/courses/:id': 'Get a specific course',
      'PUT /api/courses/:id': 'Update a course',
      'DELETE /api/courses/:id': 'Delete a course',
    },
  });
});

// CREATE
app.post('/api/courses', async (req, res, next) => {
  try {
    const errors = validateCourse(req.body);
    if (errors.length > 0) {
      return res.status(400).json({ success: false, errors });
    }

    const courses = await readCourses();
    const newCourse = {
      id: generateNextId(courses),
      name: req.body.name.trim(),
      description: req.body.description.trim(),
      target_date: req.body.target_date,
      status: req.body.status,
      created_at: new Date().toISOString(),
    };

    courses.push(newCourse);
    await writeCourses(courses);

    res.status(201).json({
      success: true,
      message: 'Course created successfully',
      data: newCourse,
    });
  } catch (error) {
    next(error);
  }
});

// READ ALL
app.get('/api/courses', async (req, res, next) => {
  try {
    const courses = await readCourses();
    res.json({ success: true, count: courses.length, data: courses });
  } catch (error) {
    next(error);
  }
});

// READ ONE
app.get('/api/courses/:id', async (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) {
      return res.status(400).json({ success: false, error: 'ID must be a positive integer' });
    }

    const courses = await readCourses();
    const course = courses.find((c) => c.id === id);

    if (!course) {
      return res.status(404).json({ success: false, error: `Course with ID ${id} not found` });
    }

    res.json({ success: true, data: course });
  } catch (error) {
    next(error);
  }
});

// UPDATE
app.put('/api/courses/:id', async (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) {
      return res.status(400).json({ success: false, error: 'ID must be a positive integer' });
    }

    const errors = validateCourse(req.body, true);
    if (errors.length > 0) {
      return res.status(400).json({ success: false, errors });
    }

    const courses = await readCourses();
    const index = courses.findIndex((c) => c.id === id);

    if (index === -1) {
      return res.status(404).json({ success: false, error: `Course with ID ${id} not found` });
    }

    // Merge: only update fields that were provided
    const updated = { ...courses[index] };
    if (req.body.name !== undefined) updated.name = req.body.name.trim();
    if (req.body.description !== undefined) updated.description = req.body.description.trim();
    if (req.body.target_date !== undefined) updated.target_date = req.body.target_date;
    if (req.body.status !== undefined) updated.status = req.body.status;

    courses[index] = updated;
    await writeCourses(courses);

    res.json({
      success: true,
      message: 'Course updated successfully',
      data: updated,
    });
  } catch (error) {
    next(error);
  }
});

// DELETE
app.delete('/api/courses/:id', async (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) {
      return res.status(400).json({ success: false, error: 'ID must be a positive integer' });
    }

    const courses = await readCourses();
    const index = courses.findIndex((c) => c.id === id);

    if (index === -1) {
      return res.status(404).json({ success: false, error: `Course with ID ${id} not found` });
    }

    const deleted = courses.splice(index, 1)[0];
    await writeCourses(courses);

    res.json({
      success: true,
      message: 'Course deleted successfully',
      data: deleted,
    });
  } catch (error) {
    next(error);
  }
});

app.get('/api/courses/stats', async (req, res, next) => {
  try {
    const courses = await readCourses();
    res.json({
      success: true,
      data: {
        total: courses.length,
        by_status: {
          'Not Started': courses.filter(c => c.status === 'Not Started').length,
          'In Progress': courses.filter(c => c.status === 'In Progress').length,
          'Completed': courses.filter(c => c.status === 'Completed').length,
        },
      },
    });
  } catch (error) {
    next(error);
  }
});   

// ============================================================
// ERROR HANDLING MIDDLEWARE
// ============================================================

app.use((err, req, res, next) => {
  console.error('Server error:', err.message);
  res.status(500).json({
    success: false,
    error: 'Internal server error',
    details: err.message,
  });
});

// ============================================================
// START SERVER
// ============================================================

initializeDataFile().then(() => {
  app.listen(PORT, () => {
    console.log(`\n🚀 CodeCraftHub API is running at http://localhost:${PORT}\n`);
  });
});   