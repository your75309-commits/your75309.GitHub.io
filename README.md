# Neon Karaoke

เครดิตต้นทาง: https://github.com/Tonwalter888/WaterMusic (GPL-3.0)
โค้ดชุดนี้เขียนใหม่ด้วย Node.js โดยอ้างอิงแนวคิดจาก README ของต้นทาง

## รันในเครื่อง (Node 18+)
    node server.js      # เปิด http://localhost:3000

## ทำลิงก์ Public (Render)
1. อัปโหลดไฟล์ทั้งหมดขึ้น GitHub repo ของคุณ (server.js ต้องอยู่ชั้นบนสุด และมีโฟลเดอร์ public)
2. ที่ render.com เลือก New > Blueprint แล้วเลือก repo นั้น
3. เปิดลิงก์ https://....onrender.com ที่ได้บนจอหลัก

## ข้อจำกัด
- ห้องและคิวเก็บในหน่วยความจำ เซิร์ฟเวอร์รีสตาร์ตแล้วหาย
- ต้องรันเซิร์ฟเวอร์เครื่องเดียว (ไม่แบ่งหลาย instance)
- ไม่มีการค้นหาชื่อเพลง ใช้การวางลิงก์
