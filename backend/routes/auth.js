const express = require("express");
const router = express.Router();
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { body, validationResult } = require("express-validator");
const db = require("../config/db");
const jwtSecret = require("../config/jwtSecret");
const verifyToken = require("../middleware/auth");
const { loginLimiter } = require("../middleware/rateLimit");
const { sendError } = require("../utils/errors");

const LEGACY_ADMIN_PASSWORD_HASH = '$2a$10$vHeN4Co2KIpngdPhpcOUD.AcXbvqLnXBaxDXgXSGn5KaQxJZ49abi';

const ensureAdminTable = async () => {
  try {
    await db.query(`
      CREATE TABLE IF NOT EXISTS admin (
        id INT PRIMARY KEY AUTO_INCREMENT,
        username VARCHAR(50) UNIQUE NOT NULL,
        email VARCHAR(100) UNIQUE NOT NULL,
        password VARCHAR(255) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    const [existing] = await db.query("SELECT id, password FROM admin WHERE username = 'admin'");
    if (existing.length === 0) {
      const hashedPassword = await bcrypt.hash('admin123', 10);
      await db.query(
        "INSERT INTO admin (username, email, password) VALUES (?, ?, ?)",
        ['admin', 'admin@portfolio.com', hashedPassword]
      );
      console.log("✅ Auto-seeded default admin account (admin / admin123)");
    } else if (existing[0].password === LEGACY_ADMIN_PASSWORD_HASH) {
      const hashedPassword = await bcrypt.hash('admin123', 10);
      await db.query(
        "UPDATE admin SET password = ? WHERE id = ? AND password = ?",
        [hashedPassword, existing[0].id, LEGACY_ADMIN_PASSWORD_HASH]
      );
      console.log("✅ Repaired the legacy default admin password hash");
    }
  } catch (err) {
    console.error("ensureAdminTable notice:", err.message);
  }
};

router.post(
  "/login",
  loginLimiter,
  [
    body("username").trim().notEmpty().withMessage("Username is required"),
    body("password").notEmpty().withMessage("Password is required"),
  ],
  async (req, res) => {
    const errors = validationResult(req);

    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: errors.array().map(e => e.msg).join(', '),
        errors: errors.array(),
      });
    }

    const { username, password } = req.body;

    try {
      await ensureAdminTable();
      const [users] = await db.query(
        "SELECT * FROM admin WHERE username = ?",
        [username]
      );

      if (users.length === 0) {
        return res.status(401).json({
          success: false,
          message: "Invalid username or password",
        });
      }

      const user = users[0];
      const passwordMatch = await bcrypt.compare(password, user.password);

      if (!passwordMatch) {
        return res.status(401).json({
          success: false,
          message: "Invalid username or password",
        });
      }

      const token = jwt.sign(
        { id: user.id, username: user.username },
        jwtSecret,
        { expiresIn: "24h" }
      );

      return res.status(200).json({
        success: true,
        message: "Login successful",
        token,
        user: {
          id: user.id,
          username: user.username,
          email: user.email,
        },
      });
    } catch (error) {
      return sendError(res, 500, "Server error", error);
    }
  }
);

router.post(
  "/change-password",
  verifyToken,
  [
    body("currentPassword").notEmpty().withMessage("Current password is required"),
    body("newPassword")
      .isLength({ min: 8 })
      .withMessage("New password must be at least 8 characters"),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        message: errors.array().map(e => e.msg).join(', '),
      });
    }

    const { currentPassword, newPassword } = req.body;

    try {
      await ensureAdminTable();
      let [users] = await db.query("SELECT * FROM admin WHERE id = ?", [req.userId]);

      if (!users || users.length === 0) {
        const [fallbackUsers] = await db.query("SELECT * FROM admin ORDER BY id ASC LIMIT 1");
        if (fallbackUsers && fallbackUsers.length > 0) {
          users = fallbackUsers;
        } else {
          return res.status(400).json({ message: "Admin user not found" });
        }
      }

      const user = users[0];
      const passwordMatch = await bcrypt.compare(currentPassword, user.password);

      if (!passwordMatch) {
        // Return 400 (Bad Request), NOT 401, to prevent Axios interceptor from logging the user out!
        return res.status(400).json({ message: "Current password is incorrect" });
      }

      const hashedPassword = await bcrypt.hash(newPassword, 10);
      await db.query("UPDATE admin SET password = ? WHERE id = ?", [hashedPassword, user.id]);

      res.json({ message: "Password changed successfully" });
    } catch (error) {
      return res.status(400).json({
        message: error.message || "Failed to change password. Please check database connection.",
      });
    }
  }
);

module.exports = router;
