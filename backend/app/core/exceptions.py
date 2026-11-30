from fastapi import HTTPException, status

class PrepIQException(HTTPException):
    def __init__(self, status_code: int, code: str, message: str, details: dict = None):
        super().__init__(
            status_code=status_code,
            detail={
                "code": code,
                "message": message,
                "details": details or {}
            }
        )

class EntityNotFoundException(PrepIQException):
    def __init__(self, entity_name: str, identifier: str):
        super().__init__(
            status_code=status.HTTP_404_NOT_FOUND,
            code="NOT_FOUND",
            message=f"{entity_name} with ID '{identifier}' was not found."
        )

class InvalidCredentialsException(PrepIQException):
    def __init__(self):
        super().__init__(
            status_code=status.HTTP_401_UNAUTHORIZED,
            code="INVALID_CREDENTIALS",
            message="Invalid email or password."
        )

class AttemptFinalizedException(PrepIQException):
    def __init__(self, attempt_id: str):
        super().__init__(
            status_code=status.HTTP_400_BAD_REQUEST,
            code="ATTEMPT_FINALIZED",
            message=f"Attempt '{attempt_id}' has already been submitted and cannot be modified."
        )
