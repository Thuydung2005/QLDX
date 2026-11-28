const express = require("express");
const router = express.Router();

// Mock in-memory storage for holds (since we don't have a Holding table yet)
// In a real app, this should be in DB with a cleanup job.
// Structure: { [route_id]: { [seat]: { expiry: timestamp, hold_id: string } } }
let holds = {};

// Cleanup expired holds every minute
setInterval(() => {
    const now = Date.now();
    for (const rid in holds) {
        for (const seat in holds[rid]) {
            if (holds[rid][seat].expiry < now) {
                delete holds[rid][seat];
            }
        }
    }
}, 60000);

// =============================================
// POST - Giữ ghế (5 phút)
// =============================================
router.post("/hold", (req, res) => {
    const { routeId, seats, holdId } = req.body;
    if (!routeId || !seats || !holdId) {
        return res.status(400).json({ success: false, message: "Thiếu thông tin giữ vé" });
    }

    const expiry = Date.now() + 5 * 60 * 1000; // 5 minutes

    if (!holds[routeId]) holds[routeId] = {};

    // Check if any seat is already held by someone else
    for (const seat of seats) {
        if (holds[routeId][seat] && holds[routeId][seat].hold_id !== holdId && holds[routeId][seat].expiry > Date.now()) {
            return res.status(409).json({ success: false, message: `Ghế ${seat} đang được người khác chọn` });
        }
    }

    // Apply hold
    for (const seat of seats) {
        holds[routeId][seat] = { expiry, hold_id: holdId };
    }

    res.json({ success: true, expiry });
});

// =============================================
// GET - Lấy các ghế đang được giữ của một chuyến
// =============================================
router.get("/seats/:routeId", (req, res) => {
    const { routeId } = req.params;
    const { holdId } = req.query; // Optional: exclude seats held by the requester

    if (!holds[routeId]) {
        return res.json({ success: true, heldSeats: [] });
    }

    const now = Date.now();
    const heldSeats = Object.keys(holds[routeId]).filter(seat => {
        const h = holds[routeId][seat];
        return h.expiry > now && h.hold_id !== holdId;
    });

    res.json({ success: true, heldSeats });
});

// =============================================
// POST - Giải phóng ghế (khi hủy hoặc hoàn thành)
// =============================================
router.post("/release", (req, res) => {
    const { routeId, seats, holdId } = req.body;
    if (holds[routeId]) {
        seats.forEach(seat => {
            if (holds[routeId][seat] && holds[routeId][seat].hold_id === holdId) {
                delete holds[routeId][seat];
            }
        });
    }
    res.json({ success: true });
});

// Helper to get held seat count for OTHER routes to use (e.g. Booking Search)
function getHeldSeatCount(routeId) {
    if (!holds[routeId]) return 0;

    const now = Date.now();
    let count = 0;
    for (const seat in holds[routeId]) {
        if (holds[routeId][seat].expiry > now) {
            count++;
        }
    }
    return count;
}

module.exports = { router, getHeldSeatCount };
