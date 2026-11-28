const express = require("express");
const router = express.Router();
const { poolPromise, sql } = require("./dbConfig");

// =============================================
// GET - Tổng hợp dữ liệu báo cáo
// =============================================
router.get("/", async (req, res) => {
    const { startDate, endDate, routeName } = req.query;

    try {
        const pool = await poolPromise;
        const request = pool.request();

        let baseWhere = "WHERE (b.return_status IS NULL OR b.return_status <> N'Hủy vé')";

        if (startDate) {
            request.input('startDate', sql.Date, startDate);
            baseWhere += " AND CAST(b.booking_date AS DATE) >= @startDate";
        }
        if (endDate) {
            request.input('endDate', sql.Date, endDate);
            baseWhere += " AND CAST(b.booking_date AS DATE) <= @endDate";
        }
        if (routeName) {
            request.input('routeName', sql.NVarChar, routeName);
            baseWhere += " AND r.route_name = @routeName";
        }

        // 1. Scorecards
        const statsQuery = `
            SELECT 
                ISNULL(SUM(b.total_seats), 0) as totalTickets,
                ISNULL(SUM(b.total_amount), 0) as totalRevenue,
                (SELECT COUNT(*) FROM Vehicles WHERE status = 'active') as activeBuses,
                (SELECT COUNT(*) FROM Customers WHERE created_at >= DATEADD(day, -30, GETDATE())) as newCustomers
            FROM Bookings b
            LEFT JOIN Routes r ON b.route_id = r.route_id
            ${baseWhere}
        `;
        const statsResult = await request.query(statsQuery);
        const stats = statsResult.recordset[0];

        // 2. Daily Revenue Chart (30 days or filtered range)
        const dailyRevenueQuery = `
            SELECT 
                CAST(b.booking_date AS DATE) as date,
                ISNULL(SUM(b.total_amount), 0) as revenue,
                ISNULL(SUM(b.total_seats), 0) as tickets
            FROM Bookings b
            LEFT JOIN Routes r ON b.route_id = r.route_id
            ${baseWhere}
            GROUP BY CAST(b.booking_date AS DATE)
            ORDER BY CAST(b.booking_date AS DATE) ASC
        `;
        const dailyRevenueResult = await request.query(dailyRevenueQuery);

        // 3. Route Performance (Pie/Doughnut)
        const routePerfQuery = `
            SELECT 
                r.route_name,
                COUNT(b.booking_id) as bookingCount,
                SUM(b.total_amount) as revenue
            FROM Bookings b
            JOIN Routes r ON b.route_id = r.route_id
            ${baseWhere}
            GROUP BY r.route_name
            ORDER BY bookingCount DESC
        `;
        const routePerfResult = await request.query(routePerfQuery);

        // 4. Payment Method Distribution
        const paymentDistQuery = `
            SELECT 
                b.payment_method,
                COUNT(b.booking_id) as count,
                SUM(b.total_amount) as total
            FROM Bookings b
            LEFT JOIN Routes r ON b.route_id = r.route_id
            ${baseWhere}
            GROUP BY b.payment_method
        `;
        const paymentDistResult = await request.query(paymentDistQuery);

        // 5. Today's Trips Summary
        const todayTripsQuery = `
            SELECT 
                r.route_name,
                COUNT(*) as tripCount,
                SUM(ISNULL(b_sub.soldSeats, 0)) as soldSeats,
                SUM(r.total_seats) as capacity,
                SUM(ISNULL(b_sub.revenue, 0)) as revenue
            FROM Routes r
            LEFT JOIN (
                SELECT 
                    route_id, 
                    SUM(total_seats) as soldSeats, 
                    SUM(total_amount) as revenue 
                FROM Bookings 
                WHERE (return_status IS NULL OR return_status <> N'Hủy vé')
                GROUP BY route_id
            ) b_sub ON r.route_id = b_sub.route_id
            WHERE CAST(r.departure_time AS DATE) = CAST(GETDATE() AS DATE)
            GROUP BY r.route_name
        `;
        const todayTripsResult = await pool.request().query(todayTripsQuery);

        // 6. Trips per Vehicle (Specific request: Số chuyến đã chạy của từng xe)
        const vehicleTripsQuery = `
            SELECT 
                v.vehicle_id, 
                v.vehicle_name as license_plate,
                v.vehicle_type,
                COUNT(r.route_id) as tripCount
            FROM Vehicles v
            LEFT JOIN Routes r ON v.vehicle_id = r.vehicle_id AND r.status = N'Đã hoàn thành'
            GROUP BY v.vehicle_id, v.vehicle_name, v.vehicle_type
            ORDER BY tripCount DESC
        `;
        const vehicleTripsRes = await pool.request().query(vehicleTripsQuery);

        // 7. Vehicle Status Distribution
        const vehicleStatusQuery = `
            SELECT status, COUNT(*) as count FROM Vehicles GROUP BY status
        `;
        const vehicleStatusRes = await pool.request().query(vehicleStatusQuery);

        // 8. Customer Growth Trend (last 30 days)
        const customerGrowthQuery = `
            SELECT CAST(created_at AS DATE) as date, COUNT(*) as count 
            FROM Customers 
            WHERE created_at >= DATEADD(day, -30, GETDATE())
            GROUP BY CAST(created_at AS DATE)
            ORDER BY date ASC
        `;
        const customerGrowthRes = await pool.request().query(customerGrowthQuery);

        // 9. Customer Gender Distribution
        const customerGenderQuery = `
            SELECT ISNULL(gender, N'Chưa xác định') as gender, COUNT(*) as count 
            FROM Customers 
            GROUP BY gender
        `;
        const customerGenderRes = await pool.request().query(customerGenderQuery);

        // 10. Top Frequent Customers (for Customer table)
        const topCustomersQuery = `
            SELECT TOP 10
                c.full_name,
                c.phone,
                COUNT(b.booking_id) as bookingCount,
                SUM(b.total_amount) as totalSpent
            FROM Customers c
            JOIN Bookings b ON c.customer_id = b.customer_id
            WHERE (b.return_status IS NULL OR b.return_status <> N'Hủy vé')
            GROUP BY c.full_name, c.phone
            ORDER BY bookingCount DESC
        `;
        const topCustomersRes = await pool.request().query(topCustomersQuery);

        res.json({
            success: true,
            summary: stats,
            charts: {
                dailyRevenue: dailyRevenueResult.recordset,
                routePerformance: routePerfResult.recordset,
                paymentDistribution: paymentDistResult.recordset,
                vehicleStatus: vehicleStatusRes.recordset,
                vehicleTrips: vehicleTripsRes.recordset,
                customerGrowth: customerGrowthRes.recordset,
                customerDemographics: customerGenderRes.recordset
            },
            tables: {
                todayTrips: todayTripsResult.recordset,
                topCustomers: topCustomersRes.recordset,
                vehicleTrips: vehicleTripsRes.recordset,
                revenueByRoute: routePerfResult.recordset
            }
        });

    } catch (err) {
        console.error("Lỗi báo cáo (Backend Error):", err.message);
        res.status(500).json({
            success: false,
            message: "Lỗi chiết xuất dữ liệu báo cáo: " + err.message
        });
    }
});

module.exports = router;
