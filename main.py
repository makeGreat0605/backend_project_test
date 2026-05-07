import os
from datetime import datetime, timedelta, timezone
from typing import List, Optional
import uuid

from fastapi import FastAPI, HTTPException, Depends, status
from fastapi.staticfiles import StaticFiles
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from pydantic import BaseModel
from jose import JWTError, jwt
from passlib.context import CryptContext
from dotenv import load_dotenv

# --- CONFIGURATION ---
load_dotenv() # .env 파일 로드

SECRET_KEY = os.getenv("SECRET_KEY", "fallback-secret-key-for-dev")
ALGORITHM = os.getenv("ALGORITHM", "HS256")
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "30"))

app = FastAPI(title="Premium Todo API with Auth")

# --- AUTH SETUP ---
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/login")

def verify_password(plain_password, hashed_password):
    return pwd_context.verify(plain_password, hashed_password)

def get_password_hash(password):
    return pwd_context.hash(password)

def create_access_token(data: dict):
    to_encode = data.copy()
    # datetime.utcnow() 대신 datetime.now(timezone.utc) 사용
    expire = datetime.now(timezone.utc) + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt

# --- MODELS ---
class User(BaseModel):
    username: str
    email: Optional[str] = None

class UserInDB(User):
    hashed_password: str

class UserCreate(BaseModel):
    username: str
    password: str

class Token(BaseModel):
    access_token: str
    token_type: str

class Todo(BaseModel):
    id: str
    title: str
    completed: bool = False
    owner: str

class TodoCreate(BaseModel):
    title: str

# --- IN-MEMORY STORAGE ---
users_db = {} # username: UserInDB
todos_db = [] # List[Todo]

# --- DEPENDENCIES ---
async def get_current_user(token: str = Depends(oauth2_scheme)):
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        username: str = payload.get("sub")
        if username is None:
            raise credentials_exception
    except JWTError:
        raise credentials_exception
    
    user = users_db.get(username)
    if user is None:
        raise credentials_exception
    return user

# --- AUTH API ---
@app.post("/api/signup")
async def signup(user_in: UserCreate):
    if user_in.username in users_db:
        raise HTTPException(status_code=400, detail="Username already registered")
    
    hashed_pwd = get_password_hash(user_in.password)
    new_user = UserInDB(username=user_in.username, hashed_password=hashed_pwd)
    users_db[user_in.username] = new_user
    return {"message": "User created successfully"}

@app.post("/api/login", response_model=Token)
async def login(form_data: OAuth2PasswordRequestForm = Depends()):
    user = users_db.get(form_data.username)
    if not user or not verify_password(form_data.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    access_token = create_access_token(data={"sub": user.username})
    return {"access_token": access_token, "token_type": "bearer"}

# --- TODO API ---
@app.get("/api/todos", response_model=List[Todo])
async def get_todos(current_user: UserInDB = Depends(get_current_user)):
    return [todo for todo in todos_db if todo.owner == current_user.username]

@app.post("/api/todos", response_model=Todo)
async def create_todo(todo_in: TodoCreate, current_user: UserInDB = Depends(get_current_user)):
    new_todo = Todo(
        id=str(uuid.uuid4()),
        title=todo_in.title,
        completed=False,
        owner=current_user.username
    )
    todos_db.append(new_todo)
    return new_todo

@app.put("/api/todos/{todo_id}", response_model=Todo)
async def update_todo(todo_id: str, current_user: UserInDB = Depends(get_current_user)):
    for todo in todos_db:
        if todo.id == todo_id and todo.owner == current_user.username:
            todo.completed = not todo.completed
            return todo
    raise HTTPException(status_code=404, detail="Todo not found")

@app.delete("/api/todos/{todo_id}")
async def delete_todo(todo_id: str, current_user: UserInDB = Depends(get_current_user)):
    global todos_db
    todos_db = [todo for todo in todos_db if not (todo.id == todo_id and todo.owner == current_user.username)]
    return {"message": "Todo deleted successfully"}

# --- STATIC FILES ---
app.mount("/", StaticFiles(directory="static", html=True), name="static")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
