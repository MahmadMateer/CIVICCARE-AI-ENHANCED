import { Router } from 'express'
import {
  listDepartments, getDepartment, createDepartment,
  updateDepartment, deleteDepartment, assignDepartmentHead,
} from '../controllers/department.controller.js'
import { authenticate, authorize } from '../middleware/auth.middleware.js'
import { validate } from '../middleware/validate.middleware.js'
import {
  createDepartmentSchema,
  updateDepartmentSchema,
  assignDepartmentHeadSchema,
} from '../validators/index.js'

const router = Router()

router.get('/', authenticate, listDepartments)
router.get('/:id', authenticate, getDepartment)
router.post('/', authenticate, authorize('ADMIN'), validate(createDepartmentSchema), createDepartment)
router.put('/:id', authenticate, authorize('ADMIN'), validate(updateDepartmentSchema), updateDepartment)
router.delete('/:id', authenticate, authorize('ADMIN'), deleteDepartment)
router.put('/:id/head', authenticate, authorize('ADMIN'), validate(assignDepartmentHeadSchema), assignDepartmentHead)

export default router
