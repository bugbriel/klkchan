from pydantic import BaseModel, Field, model_validator


class SiteSettings(BaseModel):
    announcement: str = Field(default="", max_length=200)
    registrations_open: bool = True
    read_only: bool = False  # emergencia: solo los admins pueden publicar y comentar
    report_daily_limit: int = Field(default=10, ge=1, le=100)
    report_flag_min: int = Field(default=3, ge=1, le=50)
    report_flag_percent: int = Field(default=70, ge=50, le=100)
    report_block_min: int = Field(default=8, ge=1, le=100)
    report_block_percent: int = Field(default=90, ge=50, le=100)

    @model_validator(mode="after")
    def block_is_stricter_than_flag(self):
        if self.report_block_min < self.report_flag_min or self.report_block_percent < self.report_flag_percent:
            raise ValueError("El bloqueo no puede ser menos estricto que la marca de poco fiable")
        return self


class SitePublic(BaseModel):
    announcement: str
    registrations_open: bool
    read_only: bool
