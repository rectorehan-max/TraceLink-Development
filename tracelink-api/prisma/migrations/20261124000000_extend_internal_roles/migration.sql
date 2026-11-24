-- Author: Amiel Chavez
-- Created date: 20261124
-- <---- Internal Roles Migration START ---->
ALTER TYPE "InternalRole" ADD VALUE 'ADMIN';
ALTER TYPE "InternalRole" ADD VALUE 'OPERATOR';
-- <---- Internal Roles Migration END ---->
