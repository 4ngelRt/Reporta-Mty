const express = require('express');
const router = express.Router();
const { healthCheck } = require('../db/pool');

// Endpoint de salud. Lo usan:
//  - El load balancer de Nginx (local/Docker) para saber si este
//    backend está vivo antes de enviarle tráfico.
//  - Los health checks de AWS ALB / Azure Container Apps / GCP Cloud Run.
router.get('/health', async (req, res) => {
  try {
    await healthCheck();  
    res.status(200).json({
      status: 'ok',
      service: 'reporta-mty-backend',
      instance: process.env.HOSTNAME || 'unknown',
      db: 'connected',
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    res.status(503).json({
      status: 'error',
      db: 'disconnected',
      message: err.message
      
    });
  }
});

module.exports = router;
