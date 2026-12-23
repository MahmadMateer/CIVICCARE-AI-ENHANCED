import { z } from 'zod'

const uuidSchema = z.string().uuid('Invalid identifier format')

// ============================================================================
// Auth validators
// ============================================================================
export const registerSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
    email: z.string().trim().email('Invalid email address').max(160),
    password: z.string().min(8, 'Password must be at least 8 characters').max(128),
    phone: z.string().trim().max(20).optional().or(z.literal('')),
  }),
})

export const loginSchema = z.object({
  body: z.object({
    email: z.string().trim().max(160).optional(),
    identifier: z.string().trim().max(160).optional(),
    password: z.string().min(1, 'Password is required').max(128),
    expectedRole: z.enum(['citizen', 'officer', 'admin', 'CITIZEN', 'OFFICER', 'ADMIN']).optional(),
  }).refine((d) => Boolean(d.email || d.identifier), {
    message: 'Email or Officer ID is required',
  }),
})

export const changePasswordSchema = z.object({
  body: z.object({
    currentPassword: z.string().min(1, 'Current password is required').max(128),
    newPassword: z.string().min(8, 'New password must be at least 8 characters').max(128),
  }),
})

// ============================================================================
// Complaint validators (supports both JSON and multipart FormData strings)
// ============================================================================
export const createComplaintSchema = z.object({
  body: z.object({
    title: z.string().trim().min(3, 'Title must be at least 3 characters').max(200),
    category: z.string().trim().min(1, 'Category is required').max(100),
    description: z.string().trim().min(10, 'Description must be at least 10 characters').max(4000),
    address: z.string().trim().min(3, 'Address is required').max(500),
    lat: z.coerce.number().finite().min(-90).max(90),
    lng: z.coerce.number().finite().min(-180).max(180),
    accuracy: z.coerce.number().finite().nonnegative().max(100000).optional().nullable(),
    locationMethod: z.string().trim().max(60).optional(),
    department: z.string().trim().max(120).optional(),
    imageSource: z.string().trim().max(50).optional(),
    aiSuggestion: z.string().trim().max(500).optional(),
    aiCategory: z.string().trim().max(100).optional(),
    aiDepartment: z.string().trim().max(100).optional(),
    aiConfidence: z.coerce.number().finite().min(0).max(100).optional().nullable(),
  }),
})

export const updateComplaintSchema = z.object({
  params: z.object({
    id: uuidSchema,
  }),
  body: z.object({
    status: z.enum(['PENDING', 'IN_PROGRESS', 'RESOLVED', 'REJECTED']).optional(),
    department: z.string().trim().max(120).optional(),
    departmentId: uuidSchema.optional(),
    assignedOfficerId: uuidSchema.optional().nullable(),
    priority: z.enum(['LOW', 'MEDIUM', 'HIGH']).optional(),
    remarks: z.string().trim().max(2000).optional(),
    internalRemarks: z.string().trim().max(2000).optional(),
  }),
})

export const assignComplaintSchema = z.object({
  params: z.object({
    id: uuidSchema,
  }),
  body: z.object({
    officerId: uuidSchema.optional().nullable().or(z.literal('')),
    departmentId: uuidSchema.optional().nullable().or(z.literal('')),
    priority: z.enum(['LOW', 'MEDIUM', 'HIGH']).optional(),
    status: z.enum(['PENDING', 'IN_PROGRESS', 'RESOLVED', 'REJECTED']).optional(),
    remarks: z.string().trim().max(2000).optional(),
    internalRemarks: z.string().trim().max(2000).optional(),
  }),
})

export const verifyComplaintSchema = z.object({
  params: z.object({
    id: uuidSchema,
  }),
  body: z.object({
    approved: z.boolean(),
    verificationNotes: z.string().trim().max(2000).optional(),
  }),
})

export const assignmentCreateSchema = z.object({
  body: z.object({
    complaintId: uuidSchema,
    officerId: uuidSchema,
    notes: z.string().trim().max(2000).optional(),
  }),
})

// ============================================================================
// Officer workflow validators
// ============================================================================
export const updateOfficerAvailabilitySchema = z.object({
  body: z.object({
    availabilityStatus: z.enum(['AVAILABLE', 'BUSY', 'OFF_DUTY']),
  }),
})

export const startWorkSchema = z.object({
  body: z.object({
    remarks: z.string().trim().max(2000).optional(),
  }).optional(),
})

export const inspectionUpdateSchema = z.object({
  body: z.object({
    inspectionRemarks: z.string().trim().max(2000).optional(),
    officerRemarks: z.string().trim().max(2000).optional(),
    imageType: z.enum(['INSPECTION', 'BEFORE', 'AFTER']).optional(),
  }),
})

export const resolutionSubmissionSchema = z.object({
  body: z.object({
    description: z.string().trim().min(5, 'Please provide detailed resolution remarks (min 5 characters).').max(4000),
    locationLat: z.coerce.number().finite().min(-90).max(90).optional().nullable().or(z.literal('')),
    locationLng: z.coerce.number().finite().min(-180).max(180).optional().nullable().or(z.literal('')),
    locationAccuracy: z.coerce.number().finite().nonnegative().max(100000).optional().nullable().or(z.literal('')),
  }),
})

// ============================================================================
// Settings validators
// ============================================================================
export const updateSettingsSchema = z.object({
  body: z.object({
    theme: z.enum(['light', 'dark', 'system']).optional(),
    language: z.enum(['en', 'kn', 'hi']).optional(),
    fontSize: z.enum(['small', 'medium', 'large']).optional(),
    sidebarCollapsed: z.boolean().optional(),
    emailNotifications: z.boolean().optional(),
    inAppNotifications: z.boolean().optional(),
    pushNotifications: z.boolean().optional(),
    complaintSubmissionNotifications: z.boolean().optional(),
    departmentAssignmentNotifications: z.boolean().optional(),
    inProgressNotifications: z.boolean().optional(),
    resolutionNotifications: z.boolean().optional(),
  }),
})

export const updateProfileSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2).max(120).optional(),
    email: z.string().trim().email().max(160).optional(),
    phone: z.string().trim().max(20).optional().or(z.literal('')),
    address: z.string().trim().max(500).optional(),
    city: z.string().trim().max(100).optional(),
    state: z.string().trim().max(100).optional(),
    pincode: z.string().trim().max(10).optional(),
  }),
})

// ============================================================================
// AI validators
// ============================================================================
export const chatSchema = z.object({
  body: z.object({
    message: z.string().trim().min(1, 'Message is required').max(2000, 'Message too long'),
    conversationId: uuidSchema.optional().nullable(),
  }),
})

export const intentSchema = z.object({
  body: z.object({
    message: z.string().trim().min(1, 'Message is required').max(2000),
  }),
})

// ============================================================================
// Department validators
// ============================================================================
export const createDepartmentSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2).max(100),
    description: z.string().trim().max(1000).optional(),
    head: z.string().trim().max(100).optional(),
    contactEmail: z.string().trim().email().optional().or(z.literal('')),
    contactPhone: z.string().trim().max(25).optional(),
    address: z.string().trim().max(500).optional(),
    isActive: z.boolean().optional(),
  }),
})

export const updateDepartmentSchema = z.object({
  params: z.object({ id: uuidSchema }),
  body: z.object({
    name: z.string().trim().min(2).max(100).optional(),
    description: z.string().trim().max(1000).optional(),
    head: z.string().trim().max(100).optional(),
    contactEmail: z.string().trim().email().optional().or(z.literal('')),
    contactPhone: z.string().trim().max(25).optional(),
    address: z.string().trim().max(500).optional(),
    isActive: z.boolean().optional(),
  }),
})

export const assignDepartmentHeadSchema = z.object({
  params: z.object({ id: uuidSchema }),
  body: z.object({
    head: z.string().trim().min(2).max(100),
  }),
})

// ============================================================================
// Officer & User management validators
// ============================================================================
export const createOfficerSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(160),
    departmentId: uuidSchema,
    designation: z.string().trim().max(100).optional(),
    employeeId: z.string().trim().max(50).optional(),
    area: z.string().trim().max(100).optional(),
    phone: z.string().trim().max(20).optional(),
    password: z.string().min(8).max(128).optional(),
    isActive: z.boolean().optional(),
    permissions: z.record(z.string(), z.boolean()).optional(),
  }),
})

export const updateOfficerSchema = z.object({
  params: z.object({ id: uuidSchema }),
  body: z.object({
    name: z.string().trim().min(2).max(120).optional(),
    email: z.string().trim().email().max(160).optional(),
    departmentId: uuidSchema.optional(),
    designation: z.string().trim().max(100).optional(),
    employeeId: z.string().trim().max(50).optional(),
    area: z.string().trim().max(100).optional(),
    phone: z.string().trim().max(20).optional(),
    availabilityStatus: z.enum(['AVAILABLE', 'BUSY', 'OFF_DUTY']).optional(),
    isActive: z.boolean().optional(),
    permissions: z.record(z.string(), z.boolean()).optional(),
  }),
})

export const userStatusSchema = z.object({
  params: z.object({ id: uuidSchema }),
  body: z.object({
    isActive: z.boolean(),
  }),
})

// ============================================================================
// Feedback validators
// ============================================================================
export const submitFeedbackSchema = z.object({
  body: z.object({
    complaintId: uuidSchema,
    rating: z.coerce.number().int().min(1).max(5),
    feedback: z.string().trim().max(2000).optional(),
    isSatisfied: z.boolean().optional(),
  }),
})

// ============================================================================
// System settings validators
// ============================================================================
export const systemSettingSchema = z.object({
  body: z.object({
    key: z.string().trim().min(1).max(100),
    value: z.string().max(4000),
    isSecret: z.boolean().optional(),
    description: z.string().trim().max(500).optional(),
  }),
})

export const bulkSystemSettingsSchema = z.object({
  body: z.object({
    settings: z.array(
      z.object({
        key: z.string().trim().min(1).max(100),
        value: z.string().max(4000),
        isSecret: z.boolean().optional(),
        description: z.string().trim().max(500).optional(),
      })
    ).min(1).max(50),
  }),
})
