import express from "express";
import cors from "cors";
import { writePool, readPool } from "./db.js";

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// Crea la tabla si no existe al iniciar
async function initDb() {
  await writePool.query(`
    CREATE TABLE IF NOT EXISTS productos (
      id SERIAL PRIMARY KEY,
      nombre VARCHAR(120) NOT NULL,
      categoria VARCHAR(60) NOT NULL,
      precio NUMERIC(10, 2) NOT NULL CHECK (precio >= 0),
      imagen TEXT,
      descripcion TEXT,
      creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);
}

// Salud del servicio
app.get("/health", async (_req, res) => {
  try {
    await readPool.query("SELECT 1");
    res.json({ ok: true, service: "api-granja" });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// Leer productos desde la Read Replica
app.get("/api/productos", async (_req, res) => {
  try {
    const result = await readPool.query(
      "SELECT id, nombre, categoria, precio, imagen, descripcion, creado_en FROM productos ORDER BY id DESC"
    );
    res.json(result.rows);
  } catch (err) {
    console.error("GET /api/productos error:", err);
    res.status(500).json({ error: "Error al obtener productos" });
  }
});

// Crear producto en la base Primary (se replicará a la Read Replica)
app.post("/api/productos", async (req, res) => {
  const nombre = String(req.body?.nombre || "").trim();
  const categoria = String(req.body?.categoria || "").trim();
  const precio = Number(req.body?.precio);
  const imagen = String(req.body?.imagen || "").trim();
  const descripcion = String(req.body?.descripcion || "").trim();

  if (!nombre || !categoria || Number.isNaN(precio) || precio < 0) {
    return res.status(400).json({ error: "Datos inválidos: nombre, categoría y precio válido son obligatorios" });
  }

  try {
    const result = await writePool.query(
      `INSERT INTO productos (nombre, categoria, precio, imagen, descripcion)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, nombre, categoria, precio, imagen, descripcion, creado_en`,
      [nombre, categoria, precio, imagen, descripcion]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error("POST /api/productos error:", err);
    res.status(500).json({ error: "Error al guardar producto" });
  }
});

// Eliminar producto en la base Primary
app.delete("/api/productos/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: "ID inválido" });
  }

  try {
    const result = await writePool.query(
      "DELETE FROM productos WHERE id = $1 RETURNING id",
      [id]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ error: "Producto no encontrado" });
    }
    res.json({ deleted: true, id: result.rows[0].id });
  } catch (err) {
    console.error("DELETE /api/productos/:id error:", err);
    res.status(500).json({ error: "Error al eliminar producto" });
  }
});

initDb()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`API corriendo en puerto ${PORT}`);
    });
  })
  .catch((err) => {
    console.error("Error iniciando base de datos:", err);
    process.exit(1);
  });