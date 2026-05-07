document.addEventListener('DOMContentLoaded', () => {
    // Auth Elements
    const authOverlay = document.getElementById('auth-overlay');
    const authTitle = document.getElementById('auth-title');
    const authSubtitle = document.getElementById('auth-subtitle');
    const authSubmitBtn = document.getElementById('auth-submit-btn');
    const authSwitchLink = document.getElementById('auth-switch-link');
    const switchText = document.getElementById('switch-text');
    const usernameInput = document.getElementById('username');
    const passwordInput = document.getElementById('password');

    // App Elements
    const appContainer = document.getElementById('app-container');
    const userGreeting = document.getElementById('user-greeting');
    const logoutBtn = document.getElementById('logout-btn');
    const todoInput = document.getElementById('todo-input');
    const addBtn = document.getElementById('add-btn');
    const todoList = document.getElementById('todo-list');
    const remainingCount = document.getElementById('remaining-count');
    const dateDisplay = document.getElementById('date-display');

    let isLoginMode = true;
    let token = localStorage.getItem('todo_token');
    let currentUser = localStorage.getItem('todo_user');

    // --- INITIALIZATION ---
    const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
    dateDisplay.innerText = new Date().toLocaleDateString('ko-KR', options);

    if (token) {
        showApp();
    }

    // --- AUTH LOGIC ---
    authSwitchLink.addEventListener('click', (e) => {
        e.preventDefault();
        isLoginMode = !isLoginMode;
        authTitle.innerText = isLoginMode ? 'Welcome Back' : 'Create Account';
        authSubtitle.innerText = isLoginMode ? 'Please enter your details' : 'Join us today';
        authSubmitBtn.innerText = isLoginMode ? 'Login' : 'Sign Up';
        switchText.innerText = isLoginMode ? "Don't have an account?" : 'Already have an account?';
        authSwitchLink.innerText = isLoginMode ? 'Sign up' : 'Login';
    });

    authSubmitBtn.addEventListener('click', async () => {
        const username = usernameInput.value.trim();
        const password = passwordInput.value.trim();

        if (!username || !password) return alert('Please enter both fields');

        if (isLoginMode) {
            await handleLogin(username, password);
        } else {
            await handleSignup(username, password);
        }
    });

    async function handleSignup(username, password) {
        const res = await fetch('/api/signup', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password })
        });

        if (res.ok) {
            alert('Signup successful! Please login.');
            authSwitchLink.click();
        } else {
            const err = await res.json();
            alert(err.detail || 'Signup failed');
        }
    }

    async function handleLogin(username, password) {
        const formData = new FormData();
        formData.append('username', username);
        formData.append('password', password);

        const res = await fetch('/api/login', {
            method: 'POST',
            body: formData
        });

        if (res.ok) {
            const data = await res.json();
            token = data.access_token;
            currentUser = username;
            localStorage.setItem('todo_token', token);
            localStorage.setItem('todo_user', currentUser);
            showApp();
        } else {
            alert('Invalid credentials');
        }
    }

    function showApp() {
        authOverlay.classList.add('hidden');
        appContainer.classList.remove('blurred');
        userGreeting.innerText = `${currentUser}'s Tasks`;
        fetchTodos();
    }

    logoutBtn.addEventListener('click', () => {
        localStorage.removeItem('todo_token');
        localStorage.removeItem('todo_user');
        location.reload();
    });

    // --- TODO LOGIC ---
    async function fetchTodos() {
        const res = await fetch('/api/todos', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        
        if (res.status === 401) return logoutBtn.click();
        
        const todos = await res.json();
        renderTodos(todos);
    }

    function renderTodos(todos) {
        todoList.innerHTML = '';
        let count = 0;
        
        todos.forEach(todo => {
            if (!todo.completed) count++;
            
            const li = document.createElement('li');
            li.className = `todo-item ${todo.completed ? 'completed' : ''}`;
            li.innerHTML = `
                <div class="checkbox" onclick="toggleTodo('${todo.id}')"></div>
                <span onclick="toggleTodo('${todo.id}')">${todo.title}</span>
                <button class="delete-btn" onclick="deleteTodo('${todo.id}')">×</button>
            `;
            todoList.appendChild(li);
        });
        
        remainingCount.innerText = `${count} items left`;
    }

    async function addTodo() {
        const title = todoInput.value.trim();
        if (!title) return;

        const res = await fetch('/api/todos', {
            method: 'POST',
            headers: { 
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ title })
        });

        if (res.ok) {
            todoInput.value = '';
            fetchTodos();
        }
    }

    window.toggleTodo = async (id) => {
        const res = await fetch(`/api/todos/${id}`, { 
            method: 'PUT',
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (res.ok) fetchTodos();
    };

    window.deleteTodo = async (id) => {
        const res = await fetch(`/api/todos/${id}`, { 
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (res.ok) fetchTodos();
    };

    addBtn.addEventListener('click', addTodo);
    todoInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') addTodo();
    });
});
